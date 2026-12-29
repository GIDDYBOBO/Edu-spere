import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  NIGERIAN_STATES,
  EDUCATION_LEVEL_LABELS,
  INSTITUTION_CATEGORY_LABELS,
  VERIFICATION_STATUS_LABELS,
  PUBLICATION_STATUS_LABELS,
} from '../data/nigerianStates';
import {
  getInstitutionCompleteness,
  inferCategoryFromLevel,
} from '../services/institutionService';
import {
  fetchAllRegistrarAccessRequests,
  reviewRegistrarAccessRequest,
  fetchAllChangeProposals,
  reviewInstitutionChangeProposal,
  NEW_INSTITUTION_SUBMISSION_ID,
} from '../services/firestoreInstitutionService';
import { resolveImageUrl } from '../lib/media';
import {
  fetchAdminGateStatus,
  setupAdminGatePasscode,
  verifyAdminGatePasscode,
} from '../services/adminAuthService';
import { AdminIntelligenceTab } from './AdminIntelligenceTab';
import { AdminMeNetworkSection } from './AdminMeNetworkSection';
import {
  Institution,
  InstitutionCategory,
  InstitutionLevel,
  OwnershipType,
  VerificationStatus,
  NewsArticle,
  Scholarship,
  DataReport,
  UserRole,
  RegistrarAccessRequest,
  InstitutionChangeProposal,
} from '../types';
import {
  Shield,
  Plus,
  Trash2,
  Edit2,
  AlertTriangle,
  BookOpen,
  Flag,
  LogIn,
  X,
  Eye,
  CheckCircle2,
  Send,
  Globe,
  EyeOff,
  Archive,
  RotateCcw,
  RefreshCw,
  Database,
  Loader2,
  AlertCircle,
  PhoneCall,
  Calendar,
  UserCheck,
  FileCheck2,
  ExternalLink,
  Lock,
  KeyRound,
  ShieldCheck,
  ArrowLeft,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'institutions'
  | 'registrar_requests'
  | 'academics'
  | 'admissions'
  | 'news'
  | 'intelligence'
  | 'me_network'
  | 'scholarships'
  | 'reports'
  | 'users'
  | 'audit';

type QuickViewFilter =
  | 'active'
  | 'pending'
  | 'verified_unpublished'
  | 'incomplete'
  | 'recent'
  | 'archived';

export const AdminDashboard: React.FC = () => {
  const {
    institutions,
    publicInstitutions,
    isLoadingInstitutions,
    isSavingInstitution,
    dbError,
    refreshInstitutions,
    loadVerificationHistory,
    seedBaselineRegistry,
    news,
    scholarships,
    auditLogs,
    usersList,
    roleInvites,
    dataReports,
    addInstitution,
    updateInstitution,
    submitForVerification,
    verifyInstitution,
    publishInstitution,
    unpublishInstitution,
    archiveInstitution,
    restoreInstitution,
    addCourseToInstitution,
    addNewsArticle,
    deleteNewsArticle,
    addScholarship,
    updateScholarship,
    deleteScholarship,
    updateUserRole,
    createRoleInvite,
    resolveDataReport,
    currentUser,
    isAuthenticated,
    adminSession,
    adminGateGoogleVerified,
    beginAdminGateSignIn,
    completeAdminGateSession,
    lockAdminSession,
    setCurrentTab,
    isLiveDatabase,
    openInstitutionProfile,
    showToast,
  } = useApp();

  const isSuperAdmin = currentUser.role === 'super_admin';
  const isInstitutionAdmin = currentUser.role === 'institution_admin';
  const isVerificationAdmin = currentUser.role === 'verification_admin';
  const isEditor = currentUser.role === 'editor';
  const isAuthorizedAdmin = isSuperAdmin || isVerificationAdmin || isEditor;

  const hasUnlockedAdminGate =
    Boolean(adminSession) &&
    isAuthenticated &&
    isAuthorizedAdmin &&
    adminSession!.uid === currentUser.id &&
    Date.now() < adminSession!.expiresAt;

  // Two-layer Admin Verification Gate local UI state
  const [gateSigningIn, setGateSigningIn] = useState(false);
  const [gateStatusLoading, setGateStatusLoading] = useState(false);
  const [gateMode, setGateMode] = useState<'env_configured' | 'claimed' | 'needs_setup' | null>(null);
  const [gatePasscode, setGatePasscode] = useState('');
  const [gateConfirmPasscode, setGateConfirmPasscode] = useState('');
  const [gateSubmitting, setGateSubmitting] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  useEffect(() => {
    if (hasUnlockedAdminGate || !adminGateGoogleVerified || !isAuthenticated || !isAuthorizedAdmin) {
      setGateMode(null);
      setGateStatusLoading(false);
      return;
    }

    let cancelled = false;
    setGateStatusLoading(true);
    setGateError(null);
    fetchAdminGateStatus()
      .then((res) => {
        if (!cancelled) {
          setGateMode(res.mode);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setGateError(err instanceof Error ? err.message : 'Unable to verify administrator status.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setGateStatusLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hasUnlockedAdminGate, adminGateGoogleVerified, isAuthenticated, isAuthorizedAdmin, currentUser.id]);

  const handleAdminGateGoogleSignIn = async () => {
    setGateError(null);
    setGatePasscode('');
    setGateConfirmPasscode('');
    setGateSigningIn(true);
    const res = await beginAdminGateSignIn();
    setGateSigningIn(false);
    if (!res.ok) {
      setGateError(res.error || 'Administrator Google sign-in was denied or cancelled.');
    }
  };

  const handleAdminGatePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);

    if (gateMode === 'needs_setup') {
      if (gatePasscode.trim().length < 8) {
        setGateError('Passcode must be at least 8 characters long.');
        return;
      }
      if (gatePasscode !== gateConfirmPasscode) {
        setGateError('Passcode confirmation does not match.');
        return;
      }
    } else if (!gatePasscode.trim()) {
      setGateError('Please enter the Admin Security Passcode.');
      return;
    }

    setGateSubmitting(true);
    try {
      const session =
        gateMode === 'needs_setup'
          ? await setupAdminGatePasscode(gatePasscode.trim())
          : await verifyAdminGatePasscode(gatePasscode.trim());
      setGatePasscode('');
      setGateConfirmPasscode('');
      completeAdminGateSession(session);
      showToast('Central Admin Console unlocked for this session.', 'success');
    } catch (err: any) {
      if (err?.needsSetup) {
        setGateMode('needs_setup');
      }
      setGateError(err instanceof Error ? err.message : 'Security passcode verification failed.');
    } finally {
      setGateSubmitting(false);
    }
  };

  const handleLockAndExitAdmin = async () => {
    setGatePasscode('');
    setGateConfirmPasscode('');
    setGateError(null);
    await lockAdminSession({ signOutFirebase: true });
    setCurrentTab('home');
  };

  const assignedInstitution = isInstitutionAdmin && currentUser.institutionId
    ? institutions.find((i) => i.id === currentUser.institutionId) || null
    : null;

  const scopedInstitutions = isInstitutionAdmin
    ? institutions.filter(
        (i) =>
          (currentUser.institutionId && i.id === currentUser.institutionId) ||
          i.createdBy === currentUser.id
      )
    : institutions;

  const pendingReportsCount = dataReports.filter(
    (r) => r.status === 'pending' || r.status === 'investigating'
  ).length;

  // Registrar Access Applications & Scoped Change Proposals (Super Admin Only)
  const [accessRequests, setAccessRequests] = useState<RegistrarAccessRequest[]>([]);
  const [changeProposals, setChangeProposals] = useState<InstitutionChangeProposal[]>([]);
  const [loadingRequestsTab, setLoadingRequestsTab] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [processingProposalId, setProcessingProposalId] = useState<string | null>(null);
  const [requestReviewNotes, setRequestReviewNotes] = useState<Record<string, string>>({});
  const [proposalReviewNotes, setProposalReviewNotes] = useState<Record<string, string>>({});
  const [previewImageModal, setPreviewImageModal] = useState<string | null>(null);

  const loadRegistrarAndProposalQueues = async () => {
    if (!isSuperAdmin) return;
    setLoadingRequestsTab(true);
    try {
      const [reqs, props] = await Promise.all([
        fetchAllRegistrarAccessRequests(),
        fetchAllChangeProposals(),
      ]);
      setAccessRequests(reqs);
      setChangeProposals(props);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to load registrar requests queue.',
        'warning'
      );
    } finally {
      setLoadingRequestsTab(false);
    }
  };

  useEffect(() => {
    if (hasUnlockedAdminGate && isSuperAdmin) {
      void loadRegistrarAndProposalQueues();
    } else {
      setAccessRequests([]);
      setChangeProposals([]);
    }
  }, [hasUnlockedAdminGate, isSuperAdmin, currentUser.id]);

  const pendingReqCount = accessRequests.filter(
    (r) => r.status === 'pending_review' || r.status === 'call_scheduled'
  ).length;
  const pendingPropCount = changeProposals.filter((p) => p.status === 'pending').length;

  const allTabs: { id: AdminTab; label: string; allowed: boolean }[] = [
    { id: 'overview', label: 'Platform Statistics', allowed: isSuperAdmin || isVerificationAdmin },
    { id: 'institutions', label: `Institutions (${scopedInstitutions.length})`, allowed: isSuperAdmin || isVerificationAdmin },
    {
      id: 'registrar_requests',
      label: `School Submissions (${pendingPropCount + pendingReqCount})`,
      allowed: isSuperAdmin,
    },
    { id: 'academics', label: 'Faculties & Courses', allowed: isSuperAdmin },
    { id: 'admissions', label: 'Admission Cut-offs', allowed: isSuperAdmin },
    { id: 'news', label: `Education News (${news.length})`, allowed: isSuperAdmin || isEditor },
    { id: 'intelligence', label: 'Education Intelligence', allowed: isSuperAdmin || isEditor },
    { id: 'me_network', label: 'ME Network', allowed: isSuperAdmin || isVerificationAdmin || isEditor },
    { id: 'scholarships', label: `Scholarships (${scholarships.length})`, allowed: isSuperAdmin || isVerificationAdmin || isEditor },
    { id: 'reports', label: `Data Reports (${pendingReportsCount} open)`, allowed: isSuperAdmin || isEditor },
    { id: 'users', label: 'User Roles & RBAC', allowed: isSuperAdmin },
    { id: 'audit', label: `Audit Trail (${auditLogs.length})`, allowed: isSuperAdmin || isVerificationAdmin },
  ];

  const permittedTabs = allTabs.filter((t) => t.allowed);
  const [activeTab, setActiveTab] = useState<AdminTab>(
    isEditor ? 'news' : isVerificationAdmin ? 'institutions' : 'overview'
  );
  const effectiveTab: AdminTab = permittedTabs.some((t) => t.id === activeTab)
    ? activeTab
    : (permittedTabs[0]?.id ?? 'institutions');

  // Institution Search, Filters & Quick Views
  const [instSearch, setInstSearch] = useState('');
  const [instCategoryFilter, setInstCategoryFilter] = useState('all');
  const [instLevelFilter, setInstLevelFilter] = useState('all');
  const [instOwnershipFilter, setInstOwnershipFilter] = useState('all');
  const [instVerificationFilter, setInstVerificationFilter] = useState('all');
  const [instPublicationFilter, setInstPublicationFilter] = useState('all');
  const [quickView, setQuickView] = useState<QuickViewFilter>('active');
  const [instPage, setInstPage] = useState(1);
  const [admissionsPage, setAdmissionsPage] = useState(1);
  const adminPageSize = 25;
  const [actionErrorBanner, setActionErrorBanner] = useState<string | null>(null);
  const [isSeedingBaseline, setIsSeedingBaseline] = useState(false);

  // Role Invite Form State (RBAC Tab)
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('verification_admin');
  const [inviteInstId, setInviteInstId] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // Form State for 6-Section Adding / Editing Institution
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);

  // Details Inspector & Verification Review Modals
  const [inspectingInstId, setInspectingInstId] = useState<string | null>(null);
  const [inspectedHistory, setInspectedHistory] = useState<import('../types').VerificationRecord[]>([]);
  const [loadingInspectHistory, setLoadingInspectHistory] = useState(false);
  const [verifyingInstId, setVerifyingInstId] = useState<string | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<VerificationStatus>('verified');
  const [verifySource, setVerifySource] = useState('');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Form State for Admission Cut-off Modal
  const [editingAdmissionInstId, setEditingAdmissionInstId] = useState<string | null>(null);
  const [admissionFormData, setAdmissionFormData] = useState({
    academicSession: '2025/2026',
    generalCutOffMark: 180,
    postUtmeFeeNaira: 2000,
    applicationDeadline: '',
    directEntryInfo: '',
    guidelines: '',
  });
  const [admissionErrors, setAdmissionErrors] = useState<Record<string, string>>({});

  // Form State for Faculties & Courses Manager
  const [selectedAcademicInstId, setSelectedAcademicInstId] = useState<string>(
    currentUser.institutionId || scopedInstitutions[0]?.id || ''
  );
  const effectiveAcademicInstId = scopedInstitutions.some((i) => i.id === selectedAcademicInstId)
    ? selectedAcademicInstId
    : scopedInstitutions[0]?.id || '';
  const selectedAcademicInst = scopedInstitutions.find((i) => i.id === effectiveAcademicInstId) || null;

  const [courseFormData, setCourseFormData] = useState({
    facultyName: '',
    departmentName: '',
    courseName: '',
    degreeType: 'B.Sc.',
    durationYears: 4,
    accreditationStatus: 'Full NUC Accreditation',
    cutOffMark: 200,
    oLevelRequirements: '5 SSCE credits including English Language & Mathematics',
  });
  const [courseErrors, setCourseErrors] = useState<Record<string, string>>({});

  // Form State for News
  const [isNewsModalOpen, setIsNewsModalOpen] = useState(false);
  const [newsFormData, setNewsFormData] = useState({
    title: '',
    category: 'Admissions' as NewsArticle['category'],
    summary: '',
    content: '',
    institutionName: assignedInstitution?.name || '',
    readTime: '3 min read',
  });
  const [newsFormErrors, setNewsFormErrors] = useState<Record<string, string>>({});

  // Form State for Scholarship
  const [isSchModalOpen, setIsSchModalOpen] = useState(false);
  const [schFormData, setSchFormData] = useState({
    title: '',
    providerName: '',
    providerType: 'Federal Government' as Scholarship['providerType'],
    countryOfOrigin: 'Nigeria',
    eligibleCountriesText: 'Nigeria',
    studyDestinationText: 'Nigeria',
    fundingType: 'partial' as NonNullable<Scholarship['fundingType']>,
    isFullyFunded: false,
    coverage: 'Full Tuition & Monthly Stipend',
    deadline: '2027-06-30',
    applicationUrl: 'https://',
    sourceUrl: 'https://',
    sourceName: '',
    lastVerifiedAt: '',
    verificationNote: '',
    eligibilityText: 'Minimum 5 credits in SSCE WAEC/NECO at one sitting, Enrolled undergraduate',
  });
  const [schFormErrors, setSchFormErrors] = useState<Record<string, string>>({});

  // Report notes draft map
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState({
    // Section 1: Basic Information
    name: '',
    commonName: '',
    acronym: '',
    establishmentYear: 1960,
    description: '',
    // Section 2: Institution Classification
    category: 'university' as InstitutionCategory,
    level: 'federal_university' as InstitutionLevel,
    ownership: 'Federal' as OwnershipType,
    // Section 3: Location
    state: 'Lagos',
    lga: '',
    city: 'Lagos',
    address: '',
    // Section 4: Contact Information
    websiteUrl: 'https://',
    email: '',
    phone: '',
    // Section 5: Accreditation and Verification
    accreditationBody: 'National Universities Commission (NUC)',
    accreditationStatus: '',
    accreditationReference: '',
    verificationStatus: 'draft' as VerificationStatus,
    sourceName: '',
    sourceUrl: '',
    // Section 6: Media and Branding & Leadership
    logoUrl: '',
    coverImageUrl: '',
    motto: '',
    chancellorOrPrincipal: '',
    studentPopulationRange: '',
    schoolFees: '',
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const selectedStateLgas = useMemo(() => {
    return NIGERIAN_STATES.find((s) => s.name === formData.state)?.majorLgas || [];
  }, [formData.state]);

  // Filtered institutions in admin table
  const adminInstitutions = useMemo(() => {
    const filtered = scopedInstitutions.filter((inst) => {
      const archived = Boolean(inst.isArchived || inst.publicationStatus === 'archived');

      // Quick view filtering
      if (quickView === 'archived') {
        if (!archived) return false;
      } else {
        if (archived && instPublicationFilter !== 'archived') return false;
        if (quickView === 'pending' && inst.verificationStatus !== 'pending_verification' && inst.verificationStatus !== 'draft') {
          return false;
        }
        if (quickView === 'verified_unpublished' && (inst.verificationStatus !== 'verified' || inst.publicationStatus !== 'unpublished')) {
          return false;
        }
        if (quickView === 'incomplete' && getInstitutionCompleteness(inst).isComplete) {
          return false;
        }
      }

      if (instSearch.trim()) {
        const q = instSearch.toLowerCase();
        const match =
          inst.name.toLowerCase().includes(q) ||
          (inst.commonName && inst.commonName.toLowerCase().includes(q)) ||
          (inst.acronym && inst.acronym.toLowerCase().includes(q)) ||
          (inst.formerNames && inst.formerNames.some((fn) => fn.toLowerCase().includes(q))) ||
          (inst.successorName && inst.successorName.toLowerCase().includes(q)) ||
          (inst.operationalStatusNote && inst.operationalStatusNote.toLowerCase().includes(q)) ||
          inst.city.toLowerCase().includes(q) ||
          inst.state.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (instCategoryFilter !== 'all' && inst.category !== instCategoryFilter) {
        return false;
      }
      if (instLevelFilter !== 'all' && inst.level !== instLevelFilter) {
        return false;
      }
      if (instOwnershipFilter !== 'all' && inst.ownership !== instOwnershipFilter) {
        return false;
      }
      if (instVerificationFilter !== 'all' && inst.verificationStatus !== instVerificationFilter) {
        return false;
      }
      if (instPublicationFilter !== 'all' && inst.publicationStatus !== instPublicationFilter) {
        return false;
      }
      return true;
    });

    if (quickView === 'recent') {
      return [...filtered].sort((a, b) => (b.lastUpdated || '').localeCompare(a.lastUpdated || ''));
    }
    return filtered;
  }, [
    scopedInstitutions,
    quickView,
    instSearch,
    instCategoryFilter,
    instLevelFilter,
    instOwnershipFilter,
    instVerificationFilter,
    instPublicationFilter,
  ]);

  const instTotalPages = Math.ceil(adminInstitutions.length / adminPageSize) || 1;
  const safeInstPage = Math.min(instPage, instTotalPages);
  const paginatedAdminInstitutions = useMemo(() => {
    const start = (safeInstPage - 1) * adminPageSize;
    return adminInstitutions.slice(start, start + adminPageSize);
  }, [adminInstitutions, safeInstPage]);

  const admissionsTotalPages = Math.ceil(scopedInstitutions.length / adminPageSize) || 1;
  const safeAdmissionsPage = Math.min(admissionsPage, admissionsTotalPages);
  const paginatedAdmissionsInstitutions = useMemo(() => {
    const start = (safeAdmissionsPage - 1) * adminPageSize;
    return scopedInstitutions.slice(start, start + adminPageSize);
  }, [scopedInstitutions, safeAdmissionsPage]);

  const openAddModal = () => {
    setEditingInstId(null);
    setFormSubmitError(null);
    setFormData({
      name: '',
      commonName: '',
      acronym: '',
      establishmentYear: 1960,
      description: '',
      category: 'university',
      level: 'federal_university',
      ownership: 'Federal',
      state: 'Lagos',
      lga: 'Lagos Mainland',
      city: 'Lagos',
      address: '',
      websiteUrl: 'https://',
      email: '',
      phone: '',
      accreditationBody: 'National Universities Commission (NUC)',
      accreditationStatus: '',
      accreditationReference: '',
      verificationStatus: 'draft',
      sourceName: '',
      sourceUrl: '',
      logoUrl: '',
      coverImageUrl: '',
      motto: '',
      chancellorOrPrincipal: '',
      studentPopulationRange: '',
      schoolFees: '',
    });
    setFormErrors({});
    setIsFormOpen(true);
  };

  const openEditModal = (inst: Institution) => {
    setEditingInstId(inst.id);
    setFormSubmitError(null);
    setFormData({
      name: inst.name,
      commonName: inst.commonName || '',
      acronym: inst.acronym || '',
      establishmentYear: inst.establishmentYear || 1960,
      description: inst.description || '',
      category: inst.category || inferCategoryFromLevel(inst.level),
      level: inst.level,
      ownership: inst.ownership,
      state: inst.state,
      lga: inst.lga || '',
      city: inst.city,
      address: inst.address || '',
      websiteUrl: inst.websiteUrl || 'https://',
      email: inst.email || '',
      phone: inst.phone || '',
      accreditationBody: inst.accreditationBody || 'National Universities Commission (NUC)',
      accreditationStatus: inst.accreditationStatus || '',
      accreditationReference: inst.accreditationReference || '',
      verificationStatus: inst.verificationStatus,
      sourceName: inst.sourceReference?.name || '',
      sourceUrl: inst.sourceReference?.url || '',
      logoUrl: inst.logoUrl || '',
      coverImageUrl: inst.coverImageUrl || '',
      motto: inst.motto || '',
      chancellorOrPrincipal: inst.chancellorOrPrincipal || '',
      studentPopulationRange: inst.studentPopulationRange || '',
      schoolFees: inst.schoolFeesRange || '',
    });
    setFormErrors({});
    setIsFormOpen(true);
  };

  const loadSubmissionIntoEditor = (prop: InstitutionChangeProposal) => {
    const isNew = prop.isNewInstitution || prop.institutionId === NEW_INSTITUTION_SUBMISSION_ID;
    const existingInst = !isNew
      ? institutions.find((i) => i.id === prop.institutionId) || null
      : null;
    const upd = prop.proposedUpdates || {};
    const meta = prop.newInstitutionMeta || {};

    setFormSubmitError(null);
    setFormErrors({});

    if (existingInst) {
      setEditingInstId(existingInst.id);
      setFormData({
        name: existingInst.name,
        commonName: existingInst.commonName || '',
        acronym: existingInst.acronym || '',
        establishmentYear: existingInst.establishmentYear || 1960,
        description: upd.description || existingInst.description || '',
        category: existingInst.category || inferCategoryFromLevel(existingInst.level),
        level: existingInst.level,
        ownership: existingInst.ownership,
        state: existingInst.state,
        lga: existingInst.lga || '',
        city: existingInst.city,
        address: upd.address || existingInst.address || '',
        websiteUrl: upd.websiteUrl || existingInst.websiteUrl || 'https://',
        email: upd.email || existingInst.email || '',
        phone: upd.phone || existingInst.phone || '',
        accreditationBody:
          existingInst.accreditationBody || 'National Universities Commission (NUC)',
        accreditationStatus: existingInst.accreditationStatus || '',
        accreditationReference: existingInst.accreditationReference || '',
        verificationStatus: existingInst.verificationStatus,
        sourceName: existingInst.sourceReference?.name || '',
        sourceUrl: existingInst.sourceReference?.url || '',
        logoUrl: existingInst.logoUrl || '',
        coverImageUrl: existingInst.coverImageUrl || '',
        motto: upd.motto || existingInst.motto || '',
        chancellorOrPrincipal:
          upd.chancellorOrPrincipal || existingInst.chancellorOrPrincipal || '',
        studentPopulationRange:
          upd.studentPopulationRange || existingInst.studentPopulationRange || '',
        schoolFees: upd.schoolFeesRange || existingInst.schoolFeesRange || '',
      });
    } else {
      const level = (meta.level as InstitutionLevel) || 'private_university';
      setEditingInstId(null);
      setFormData({
        name: prop.institutionName || '',
        commonName: '',
        acronym: meta.acronym || '',
        establishmentYear: new Date().getFullYear(),
        description: upd.description || prop.summary || '',
        category: inferCategoryFromLevel(level),
        level,
        ownership: (meta.ownership as OwnershipType) || 'Private',
        state: meta.state || 'Lagos',
        lga: meta.lga || '',
        city: meta.city || meta.state || 'Lagos',
        address: upd.address || '',
        websiteUrl: upd.websiteUrl || 'https://',
        email: upd.email || prop.officialEmail || '',
        phone: upd.phone || prop.officialPhone || '',
        accreditationBody:
          meta.accreditationBody || 'National Universities Commission (NUC)',
        accreditationStatus: '',
        accreditationReference: '',
        verificationStatus: 'pending_verification',
        sourceName: `Submitted by ${prop.proposerName}${prop.officialTitle ? ` (${prop.officialTitle})` : ''}`,
        sourceUrl: upd.websiteUrl || '',
        logoUrl: '',
        coverImageUrl: '',
        motto: upd.motto || '',
        chancellorOrPrincipal: upd.chancellorOrPrincipal || '',
        studentPopulationRange: upd.studentPopulationRange || '',
        schoolFees: upd.schoolFeesRange || '',
      });
    }
    setIsFormOpen(true);
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    const trimmedName = formData.name.trim();
    if (!trimmedName) errors.name = 'Official institution name is required.';
    if (trimmedName) {
      const duplicate = institutions.find(
        (i) =>
          i.id !== editingInstId &&
          i.name.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (duplicate) {
        errors.name = `An institution named "${duplicate.name}" already exists in Cloud Firestore (ID: ${duplicate.id}).`;
      }
    }
    if (!formData.state.trim()) errors.state = 'State / FCT is required.';
    if (!formData.lga.trim()) errors.lga = 'Local Government Area (LGA) is required.';
    if (!formData.city.trim()) errors.city = 'City or town is required.';
    if (!formData.address.trim()) errors.address = 'Physical street/campus address is required.';
    if (!formData.description.trim() || formData.description.trim().length < 20) {
      errors.description = 'Provide at least 20 characters of factual overview.';
    }
    const currentYear = new Date().getFullYear();
    if (formData.establishmentYear < 1850 || formData.establishmentYear > currentYear) {
      errors.establishmentYear = `Valid establishment year required (1850 - ${currentYear}).`;
    }
    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Enter a valid official email address.';
    }
    const cleanedWebsite = formData.websiteUrl.trim();
    if (cleanedWebsite && cleanedWebsite !== 'https://' && !/^https?:\/\/.+\..+/.test(cleanedWebsite)) {
      errors.websiteUrl = 'Website must be a valid http:// or https:// URL.';
    }
    if (formData.sourceUrl.trim() && !/^https?:\/\/.+\..+/.test(formData.sourceUrl.trim())) {
      errors.sourceUrl = 'Source URL must begin with http:// or https://';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setFormSubmitError(null);

    const existingInst = editingInstId
      ? institutions.find((i) => i.id === editingInstId)
      : undefined;

    const normalizedWebsite =
      formData.websiteUrl.trim() === 'https://' ? '' : formData.websiteUrl.trim();

    const sourceRefPayload = formData.sourceName.trim()
      ? {
          name: formData.sourceName.trim(),
          url: formData.sourceUrl.trim() || undefined,
          verificationDate: existingInst?.sourceReference?.verificationDate,
        }
      : existingInst?.sourceReference;

    let result;
    if (editingInstId) {
      result = await updateInstitution(
        editingInstId,
        {
          name: formData.name.trim(),
          commonName: formData.commonName.trim() || undefined,
          acronym: formData.acronym.trim(),
          category: formData.category,
          level: formData.level,
          ownership: formData.ownership,
          state: formData.state,
          lga: formData.lga.trim(),
          city: formData.city.trim(),
          address: formData.address.trim(),
          establishmentYear: Number(formData.establishmentYear),
          motto: formData.motto.trim(),
          websiteUrl: normalizedWebsite,
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          logoUrl: formData.logoUrl.trim() || undefined,
          coverImageUrl: formData.coverImageUrl.trim() || undefined,
          chancellorOrPrincipal: formData.chancellorOrPrincipal.trim() || undefined,
          studentPopulationRange: formData.studentPopulationRange.trim() || undefined,
          schoolFeesRange: formData.schoolFees.trim() || undefined,
          description: formData.description.trim(),
          accreditationBody: formData.accreditationBody.trim(),
          accreditationStatus: formData.accreditationStatus.trim() || undefined,
          accreditationReference: formData.accreditationReference.trim() || undefined,
          sourceReference: sourceRefPayload,
        },
        `Edited registry record for "${formData.name.trim()}"`
      );
    } else {
      result = await addInstitution({
        name: formData.name.trim(),
        commonName: formData.commonName.trim() || undefined,
        acronym: formData.acronym.trim(),
        category: formData.category,
        level: formData.level,
        ownership: formData.ownership,
        state: formData.state,
        lga: formData.lga.trim(),
        city: formData.city.trim(),
        address: formData.address.trim(),
        establishmentYear: Number(formData.establishmentYear),
        motto: formData.motto.trim(),
        websiteUrl: normalizedWebsite,
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        logoUrl: formData.logoUrl.trim() || undefined,
        coverImageUrl: formData.coverImageUrl.trim() || undefined,
        chancellorOrPrincipal: formData.chancellorOrPrincipal.trim() || undefined,
        studentPopulationRange: formData.studentPopulationRange.trim() || undefined,
        verificationStatus: formData.verificationStatus === 'pending_verification' ? 'pending_verification' : 'draft',
        accreditationBody: formData.accreditationBody.trim(),
        accreditationStatus: formData.accreditationStatus.trim() || undefined,
        accreditationReference: formData.accreditationReference.trim() || undefined,
        description: formData.description.trim(),
        schoolFeesRange: formData.schoolFees.trim() || undefined,
        sourceReference: sourceRefPayload,
      });
    }

    if (result.ok) {
      setIsFormOpen(false);
    } else {
      setFormSubmitError(result.error || 'Could not save institution record.');
    }
  };

  const openVerificationModal = (inst: Institution) => {
    setVerifyingInstId(inst.id);
    setVerifyStatus(inst.verificationStatus === 'rejected' ? 'rejected' : 'verified');
    setVerifySource(inst.sourceReference?.name || inst.accreditationBody || '');
    setVerifyNotes(inst.verificationNotes || '');
    setVerifyError(null);
  };

  const openInspectModal = async (inst: Institution) => {
    setInspectingInstId(inst.id);
    setInspectedHistory(inst.verificationHistory || []);
    setLoadingInspectHistory(true);
    try {
      const history = await loadVerificationHistory(inst.id);
      if (history.length > 0) {
        setInspectedHistory(history);
      }
    } finally {
      setLoadingInspectHistory(false);
    }
  };

  const handleSeedBaseline = async () => {
    setActionErrorBanner(null);
    setIsSeedingBaseline(true);
    const res = await seedBaselineRegistry();
    setIsSeedingBaseline(false);
    if (!res.ok && res.error) {
      setActionErrorBanner(res.error);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingInstId) return;
    if (!verifySource.trim()) {
      setVerifyError('Specify the official source used for this verification decision (e.g., NUC / NBTE / NCCE / Federal Gazette).');
      return;
    }
    setVerifyError(null);
    const res = await verifyInstitution(
      verifyingInstId,
      verifyStatus,
      verifySource.trim(),
      verifyNotes.trim() || undefined
    );
    if (res.ok) {
      setVerifyingInstId(null);
    } else {
      setVerifyError(res.error || 'Verification update failed.');
    }
  };

  const handleLifecycleAction = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setActionErrorBanner(null);
    const res = await fn();
    if (!res.ok && res.error) {
      setActionErrorBanner(res.error);
    }
  };

  const openAdmissionEditor = (inst: Institution) => {
    setEditingAdmissionInstId(inst.id);
    setAdmissionFormData({
      academicSession: inst.admissionInfo?.academicSession || '2025/2026',
      generalCutOffMark: inst.admissionInfo?.generalCutOffMark || 180,
      postUtmeFeeNaira: inst.admissionInfo?.postUtmeFeeNaira ?? 2000,
      applicationDeadline: inst.admissionInfo?.applicationDeadline || '',
      directEntryInfo: inst.admissionInfo?.directEntryInfo || '',
      guidelines: inst.admissionInfo?.guidelines || '',
    });
    setAdmissionErrors({});
  };

  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmissionInstId) return;
    const errs: Record<string, string> = {};
    if (admissionFormData.generalCutOffMark < 100 || admissionFormData.generalCutOffMark > 400) {
      errs.generalCutOffMark = 'UTME cut-off mark must be between 100 and 400.';
    }
    if (!admissionFormData.guidelines.trim()) {
      errs.guidelines = 'Screening and CAPS admission guidelines are required.';
    }
    if (Object.keys(errs).length > 0) {
      setAdmissionErrors(errs);
      return;
    }

    const existing = institutions.find((i) => i.id === editingAdmissionInstId);
    const res = await updateInstitution(
      editingAdmissionInstId,
      {
        admissionInfo: {
          ...existing?.admissionInfo,
          academicSession: admissionFormData.academicSession.trim() || '2025/2026',
          generalCutOffMark: Number(admissionFormData.generalCutOffMark),
          postUtmeFeeNaira: Number(admissionFormData.postUtmeFeeNaira),
          applicationDeadline: admissionFormData.applicationDeadline.trim() || undefined,
          directEntryInfo: admissionFormData.directEntryInfo.trim() || undefined,
          guidelines: admissionFormData.guidelines.trim(),
        },
      },
      `Updated JAMB/admission rules for ${existing?.name || editingAdmissionInstId}`
    );
    if (res.ok) {
      setEditingAdmissionInstId(null);
    } else {
      setAdmissionErrors({ submit: res.error || 'Could not save admission cut-off updates.' });
    }
  };

  const handleCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAcademicInstId) {
      setCourseErrors({ submit: 'No institution record selected or available to attach this programme.' });
      return;
    }
    const errs: Record<string, string> = {};
    if (!courseFormData.facultyName.trim()) errs.facultyName = 'Faculty / School name is required.';
    if (!courseFormData.departmentName.trim()) errs.departmentName = 'Department name is required.';
    if (!courseFormData.courseName.trim()) errs.courseName = 'Course / Programme title is required.';
    if (Object.keys(errs).length > 0) {
      setCourseErrors(errs);
      return;
    }

    const res = await addCourseToInstitution(
      effectiveAcademicInstId,
      courseFormData.facultyName,
      courseFormData.departmentName,
      {
        name: courseFormData.courseName.trim(),
        degreeType: courseFormData.degreeType.trim(),
        durationYears: Number(courseFormData.durationYears),
        accreditationStatus: courseFormData.accreditationStatus.trim(),
        cutOffMark: Number(courseFormData.cutOffMark),
        oLevelRequirements: courseFormData.oLevelRequirements.trim(),
      }
    );

    if (res.ok) {
      setCourseFormData((prev) => ({
        ...prev,
        courseName: '',
      }));
      setCourseErrors({});
    } else {
      setCourseErrors({ submit: res.error || 'Could not save academic programme.' });
    }
  };

  const handleNewsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!newsFormData.title.trim()) errs.title = 'Headline is required';
    if (!newsFormData.summary.trim()) errs.summary = 'Summary is required';
    if (!newsFormData.content.trim()) errs.content = 'Full report content is required';
    if (Object.keys(errs).length > 0) {
      setNewsFormErrors(errs);
      return;
    }

    addNewsArticle({
      title: newsFormData.title.trim(),
      category: newsFormData.category,
      summary: newsFormData.summary.trim(),
      content: newsFormData.content.trim(),
      institutionId: isInstitutionAdmin ? currentUser.institutionId : undefined,
      institutionName:
        isInstitutionAdmin && assignedInstitution
          ? assignedInstitution.name
          : newsFormData.institutionName.trim() || undefined,
      readTime: newsFormData.readTime,
      isPublished: true,
      imageUrl: '/images/campus_faculty_building_1794428718479.jpg',
    });

    setIsNewsModalOpen(false);
    setNewsFormData({
      title: '',
      category: 'Admissions',
      summary: '',
      content: '',
      institutionName: assignedInstitution?.name || '',
      readTime: '3 min read',
    });
    setNewsFormErrors({});
  };

  const handleSchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!schFormData.title.trim()) errs.title = 'Scholarship title is required';
    if (!schFormData.providerName.trim()) errs.providerName = 'Provider name is required';
    if (!/^https?:\/\//i.test(schFormData.applicationUrl.trim())) {
      errs.applicationUrl = 'A valid https:// application portal URL is required';
    }
    if (!/^https?:\/\//i.test(schFormData.sourceUrl.trim())) {
      errs.sourceUrl = 'A valid https:// official source URL is required for verification';
    }
    if (Object.keys(errs).length > 0) {
      setSchFormErrors(errs);
      return;
    }

    const canApprove = isSuperAdmin || isVerificationAdmin;
    const hasVerifiedDate = Boolean(schFormData.lastVerifiedAt.trim());
    const markVerified = canApprove && hasVerifiedDate;

    addScholarship({
      title: schFormData.title.trim(),
      providerName: schFormData.providerName.trim(),
      providerType: schFormData.providerType,
      countryOfOrigin: schFormData.countryOfOrigin.trim() || undefined,
      eligibleCountries: schFormData.eligibleCountriesText.split(',').map((s) => s.trim()).filter(Boolean),
      studyDestination: schFormData.studyDestinationText.split(',').map((s) => s.trim()).filter(Boolean),
      fundingType: schFormData.fundingType,
      isFullyFunded: schFormData.isFullyFunded,
      coverage: schFormData.coverage.trim(),
      deadline: schFormData.deadline,
      applicationUrl: schFormData.applicationUrl.trim(),
      sourceUrl: schFormData.sourceUrl.trim(),
      sourceName: schFormData.sourceName.trim() || schFormData.providerName.trim(),
      lastVerifiedAt: markVerified ? schFormData.lastVerifiedAt.trim() : undefined,
      verificationNote: schFormData.verificationNote.trim() || undefined,
      educationLevels: ['Undergraduate (100L - 400L)', 'Postgraduate'],
      eligibilityCriteria: schFormData.eligibilityText.split(',').map((s) => s.trim()).filter(Boolean),
      verificationStatus: markVerified ? 'verified' : 'pending_review',
      recordType: 'opportunity',
      isVerified: markVerified,
    });

    setIsSchModalOpen(false);
    setSchFormData({
      title: '',
      providerName: '',
      providerType: 'Federal Government',
      countryOfOrigin: 'Nigeria',
      eligibleCountriesText: 'Nigeria',
      studyDestinationText: 'Nigeria',
      fundingType: 'partial',
      isFullyFunded: false,
      coverage: 'Full Tuition & Monthly Stipend',
      deadline: '2027-06-30',
      applicationUrl: 'https://',
      sourceUrl: 'https://',
      sourceName: '',
      lastVerifiedAt: '',
      verificationNote: '',
      eligibilityText: 'Minimum 5 credits in SSCE WAEC/NECO at one sitting, Enrolled undergraduate',
    });
    setSchFormErrors({});
  };

  if (!hasUnlockedAdminGate) {
    const showStep2Passcode =
      adminGateGoogleVerified && isAuthenticated && isAuthorizedAdmin;

    return (
      <div className="min-h-[78vh] flex items-center justify-center py-10 px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 text-white border-b border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-teal-400">
                <Lock className="w-3.5 h-3.5" />
                <span>Security Gate</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {showStep2Passcode ? 'Step 2 of 2' : 'Step 1 of 2'}
              </span>
            </div>
            <h1 className="text-lg font-bold tracking-tight">
              Central Administration Verification
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Public website sessions are completely isolated from this console. Two-layer
              administrator verification is required on every entry.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {gateError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{gateError}</span>
              </div>
            )}

            {!showStep2Passcode ? (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5 text-xs text-slate-600">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-teal-700" />
                    <span>Layer 1: Authorized Administrator Account</span>
                  </div>
                  <p className="leading-relaxed">
                    Sign in explicitly with an authorized Super Admin, Verification Admin, or
                    Editorial Google account. Standard student, parent, and public sessions are
                    automatically cleared here.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAdminGateGoogleSignIn}
                  disabled={gateSigningIn}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {gateSigningIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-teal-400" />
                  ) : (
                    <LogIn className="w-4 h-4 text-teal-400" />
                  )}
                  <span>
                    {gateSigningIn ? 'Verifying Administrator Account...' : 'Administrator Sign-In with Google'}
                  </span>
                </button>
              </div>
            ) : gateStatusLoading ? (
              <div className="py-6 text-center space-y-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-teal-700" />
                <p>Checking server security gate configuration...</p>
              </div>
            ) : (
              <form onSubmit={handleAdminGatePasscodeSubmit} className="space-y-4">
                <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between text-teal-900 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-teal-700" />
                      <span>Account Verified</span>
                    </span>
                    <span className="uppercase text-[10px] tracking-wider bg-teal-700 text-white px-2 py-0.5 rounded">
                      {currentUser.role.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-teal-800 break-all">
                    {currentUser.email}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <KeyRound className="w-4 h-4 text-slate-700" />
                    <span>
                      {gateMode === 'needs_setup'
                        ? 'Layer 2: Create First-Run Admin Security Passcode'
                        : 'Layer 2: Enter Admin Security Passcode'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {gateMode === 'needs_setup'
                      ? 'Set a dedicated server-side admin passcode (minimum 8 characters) to lock this console against unauthorized browser access.'
                      : 'Enter the server-side security passcode to unlock administrative records and tools for this session.'}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {gateMode === 'needs_setup' ? 'New Admin Passcode' : 'Admin Security Passcode'}
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      value={gatePasscode}
                      onChange={(e) => setGatePasscode(e.target.value)}
                      placeholder="Enter passcode..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      required
                    />
                  </div>

                  {gateMode === 'needs_setup' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Confirm Admin Passcode
                      </label>
                      <input
                        type="password"
                        autoComplete="off"
                        value={gateConfirmPasscode}
                        onChange={(e) => setGateConfirmPasscode(e.target.value)}
                        placeholder="Re-enter passcode..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                        required
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={gateSubmitting}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {gateSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>
                    {gateSubmitting
                      ? 'Verifying...'
                      : gateMode === 'needs_setup'
                        ? 'Save Passcode & Unlock Console'
                        : 'Unlock Admin Console'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void lockAdminSession({ signOutFirebase: true })}
                  className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors"
                >
                  Sign Out / Switch Google Account
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-center">
              <button
                type="button"
                onClick={handleLockAndExitAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Public Website</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const inspectingInst = inspectingInstId
    ? institutions.find((i) => i.id === inspectingInstId) || null
    : null;
  const verifyingInst = verifyingInstId
    ? institutions.find((i) => i.id === verifyingInstId) || null
    : null;

  const totalCount = scopedInstitutions.length;
  const activeCount = scopedInstitutions.filter((i) => !i.isArchived && i.publicationStatus !== 'archived').length;
  const publishedCount = scopedInstitutions.filter((i) => !i.isArchived && i.publicationStatus === 'published').length;
  const pendingVerificationOnlyCount = scopedInstitutions.filter(
    (i) => !i.isArchived && i.verificationStatus === 'pending_verification'
  ).length;
  const rejectedCount = scopedInstitutions.filter(
    (i) => !i.isArchived && i.verificationStatus === 'rejected'
  ).length;
  const draftCount = scopedInstitutions.filter(
    (i) => !i.isArchived && i.verificationStatus === 'draft'
  ).length;
  const pendingCount = scopedInstitutions.filter(
    (i) => !i.isArchived && (i.verificationStatus === 'draft' || i.verificationStatus === 'pending_verification')
  ).length;
  const verifiedUnpublishedCount = scopedInstitutions.filter(
    (i) => !i.isArchived && i.verificationStatus === 'verified' && i.publicationStatus === 'unpublished'
  ).length;
  const incompleteCount = scopedInstitutions.filter(
    (i) => !i.isArchived && !getInstitutionCompleteness(i).isComplete
  ).length;
  const archivedCount = scopedInstitutions.filter(
    (i) => Boolean(i.isArchived || i.publicationStatus === 'archived')
  ).length;

  return (
    <div className="w-full space-y-6">
      <div className="app-container space-y-6">

        {/* Top Admin Header Bar */}
        <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
              <Shield className="w-4 h-4" />
              <span>EduSphere Nigeria Central Administration</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isInstitutionAdmin && assignedInstitution
                ? `${assignedInstitution.name} — Institutional Portal`
                : isVerificationAdmin
                  ? 'Verification & Charter Review Desk'
                  : isEditor
                    ? 'Editorial & Data Integrity Desk'
                    : 'Institution Registry & Lifecycle Governance'}
            </h1>
            <p className="text-xs text-slate-300">
              Signed in as <strong className="text-white">{currentUser.fullName}</strong> ({currentUser.email}) · Role:{' '}
              <span className="capitalize text-teal-300">{currentUser.role.replace('_', ' ')}</span>
              {isInstitutionAdmin && assignedInstitution && (
                <> · Scope: <span className="text-amber-300">{assignedInstitution.acronym || assignedInstitution.name} Only</span></>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => refreshInstitutions()}
              disabled={isLoadingInstitutions}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInstitutions ? 'animate-spin' : ''}`} />
              <span>Sync Firestore</span>
            </button>
            {isSuperAdmin && institutions.length < 10 && (
              <button
                onClick={handleSeedBaseline}
                disabled={isSeedingBaseline}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold rounded-lg border border-teal-700/60 transition-colors flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSeedingBaseline ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                <span>{isSeedingBaseline ? 'Seeding Baseline...' : 'Import Baseline Registry'}</span>
              </button>
            )}
            {(isSuperAdmin || isInstitutionAdmin) && (
              <button
                onClick={openAddModal}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Institution</span>
              </button>
            )}
            <button
              onClick={handleLockAndExitAdmin}
              className="px-3.5 py-2 bg-red-600/90 hover:bg-red-600 text-white text-xs font-semibold rounded-lg border border-red-500 transition-colors flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock &amp; Exit Admin</span>
            </button>
          </div>
        </div>

        {/* Cloud Firestore Connection / Sync Error Status */}
        {dbError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block">Cloud Firestore Sync Error</strong>
                <span>{dbError}</span>
              </div>
            </div>
            <button
              onClick={() => refreshInstitutions()}
              className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white rounded-md font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Admin Navigation Tabs */}
        <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 shadow-sm overflow-x-auto">
          {permittedTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                effectiveTab === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {effectiveTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs text-slate-500 font-medium">Total Institutions</span>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{totalCount}</div>
                <div className="text-[11px] text-slate-500">{activeCount} active · {archivedCount} archived</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs text-slate-500 font-medium">Published Institutions</span>
                <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">{publishedCount}</div>
                <div className="text-[11px] text-slate-500">Live publicly ({publicInstitutions.length} visible)</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs text-slate-500 font-medium">Pending Verification</span>
                <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums">{pendingVerificationOnlyCount}</div>
                <div className="text-[11px] text-slate-500">Submitted for approval review</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs text-slate-500 font-medium">Rejected Institutions</span>
                <div className="text-2xl font-bold text-red-700 font-mono tabular-nums">{rejectedCount}</div>
                <div className="text-[11px] text-slate-500">Blocked from public directory</div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-1">
                <span className="text-xs text-slate-500 font-medium">Draft Institutions</span>
                <div className="text-2xl font-bold text-teal-800 font-mono tabular-nums">{draftCount}</div>
                <div className="text-[11px] text-slate-500">{verifiedUnpublishedCount} verified &amp; ready to publish</div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Cloud Firestore Registry &amp; Governance Architecture
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                All institutional records, verification decisions, slug uniqueness locks (<code className="text-teal-800 bg-slate-100 px-1 py-0.5 rounded font-mono">/institution_slugs</code>), and immutable audit logs are persisted in Google Cloud Firestore and protected by server-side <code className="text-teal-800 bg-slate-100 px-1 py-0.5 rounded font-mono">firestore.rules</code>. Only records with <code className="font-mono">verificationStatus == &apos;verified&apos;</code> can be published, and only <code className="font-mono">publicationStatus == &apos;published&apos;</code> records are readable by public visitors.
              </p>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-800">Database Connection:</span>
                  <span className="font-medium text-emerald-700">
                    {isLiveDatabase ? 'Connected to Cloud Firestore (Persistent Backend)' : 'Connecting...'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-800">Public Visibility Rule:</span>
                  <span className="font-mono text-slate-600">publicationStatus == &apos;published&apos; &amp;&amp; isArchived == false</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-800">Separation of Duties:</span>
                  <span className="text-slate-600">Institution Admin (Draft/Submit) → Verification Admin (Approve/Reject) → Super Admin (Publish)</span>
                </div>
              </div>
            </div>

            <AdminMeNetworkSection />
          </div>
        )}

        {/* TAB 2: INSTITUTIONS LIFECYCLE TABLE */}
        {effectiveTab === 'institutions' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden space-y-4 p-5">
            {isInstitutionAdmin && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                <strong>Scoped Institutional Access:</strong> As an Institution Administrator, you can update profile details, submit drafts for verification, and manage academics for{' '}
                <strong>{assignedInstitution?.name || 'your assigned institution'}</strong> only. Charter verification approval, public publishing, and archiving require Super Administrator clearance.
              </div>
            )}

            {actionErrorBanner && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{actionErrorBanner}</span>
                </div>
                <button
                  onClick={() => setActionErrorBanner(null)}
                  className="text-red-600 hover:text-red-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Manage Institutions Registry
                </h3>
                <p className="text-xs text-slate-500">
                  {isSuperAdmin
                    ? 'Create, inspect, update, verify, publish, unpublish, or archive registered institutions.'
                    : 'Inspect, update details, and submit updates for verification for your assigned institution.'}
                </p>
              </div>

              {/* Quick Lifecycle Views */}
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'active', label: `All Active (${activeCount})` },
                  { id: 'pending', label: `Pending / Draft (${pendingCount})` },
                  { id: 'verified_unpublished', label: `Verified Unpublished (${verifiedUnpublishedCount})` },
                  { id: 'incomplete', label: `Incomplete (${incompleteCount})` },
                  { id: 'recent', label: 'Recently Updated' },
                  { id: 'archived', label: `Archived (${archivedCount})` },
                ] as { id: QuickViewFilter; label: string }[]).map((qv) => (
                  <button
                    key={qv.id}
                    onClick={() => {
                      setQuickView(qv.id);
                      setInstPage(1);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${
                      quickView === qv.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {qv.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search & Multi-Faceted Filters */}
            {(isSuperAdmin || isVerificationAdmin || isInstitutionAdmin) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-1">
                <input
                  type="text"
                  value={instSearch}
                  onChange={(e) => {
                    setInstSearch(e.target.value);
                    setInstPage(1);
                  }}
                  placeholder="Search name, former name, acronym, state..."
                  className="lg:col-span-2 px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
                <select
                  value={instCategoryFilter}
                  onChange={(e) => {
                    setInstCategoryFilter(e.target.value);
                    setInstPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                >
                  <option value="all">All Categories</option>
                  {Object.entries(INSTITUTION_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <select
                  value={instLevelFilter}
                  onChange={(e) => {
                    setInstLevelFilter(e.target.value);
                    setInstPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                >
                  <option value="all">All Institution Types</option>
                  {Object.entries(EDUCATION_LEVEL_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
                <select
                  value={instOwnershipFilter}
                  onChange={(e) => {
                    setInstOwnershipFilter(e.target.value);
                    setInstPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                >
                  <option value="all">All Ownership</option>
                  <option value="Federal">Federal</option>
                  <option value="State">State</option>
                  <option value="Private">Private</option>
                  <option value="Missionary">Missionary</option>
                  <option value="Community">Community</option>
                </select>
                <div className="flex gap-1.5">
                  <select
                    value={instVerificationFilter}
                    onChange={(e) => {
                      setInstVerificationFilter(e.target.value);
                      setInstPage(1);
                    }}
                    className="w-1/2 px-2 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                  >
                    <option value="all">Verification</option>
                    {Object.entries(VERIFICATION_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                  <select
                    value={instPublicationFilter}
                    onChange={(e) => {
                      setInstPublicationFilter(e.target.value);
                      setInstPage(1);
                    }}
                    className="w-1/2 px-2 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                  >
                    <option value="all">Publication</option>
                    {Object.entries(PUBLICATION_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {isLoadingInstitutions ? (
              <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                <span>Loading institution records from Cloud Firestore...</span>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-3">Institution Name</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">State</th>
                      <th className="py-3 px-3">Ownership</th>
                      <th className="py-3 px-3">Verification Status</th>
                      <th className="py-3 px-3">Publication Status</th>
                      <th className="py-3 px-3">Date Created</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedAdminInstitutions.map((inst) => {
                      const comp = getInstitutionCompleteness(inst);
                      const isArch = Boolean(inst.isArchived || inst.publicationStatus === 'archived');
                      const isPub = inst.publicationStatus === 'published' && !isArch;

                      return (
                        <tr key={inst.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3">
                            <button
                              onClick={() => openInstitutionProfile(inst.id)}
                              className="font-semibold text-slate-900 hover:text-teal-700 text-left block"
                            >
                              {inst.name}
                            </button>
                            <div className="text-[11px] text-slate-500">
                              {inst.acronym || 'No acronym'}
                              {inst.formerNames && inst.formerNames.length > 0
                                ? ` · Formerly: ${inst.formerNames[0]}`
                                : inst.commonName && inst.commonName !== inst.name
                                ? ` · "${inst.commonName}"`
                                : ''}
                              {` · ${comp.score}/${comp.total} completeness`}
                            </div>
                            {(inst.isHistorical || inst.operationalStatusNote) && (
                              <div className="text-[10px] text-amber-800 font-medium mt-0.5 line-clamp-1">
                                {inst.isHistorical ? 'Historical / Converted' : 'Advisory Note'}
                                {inst.successorName ? ` → ${inst.successorName}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            <div className="font-medium text-slate-800">
                              {EDUCATION_LEVEL_LABELS[inst.level] || inst.level}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {INSTITUTION_CATEGORY_LABELS[inst.category] || inst.category}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            <div className="font-medium text-slate-800">{inst.state}</div>
                            <div className="text-[11px] text-slate-400">{inst.city}</div>
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-800">
                            {inst.ownership}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-semibold text-[11px] border ${
                                inst.verificationStatus === 'verified'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : inst.verificationStatus === 'pending_verification'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : inst.verificationStatus === 'rejected' || inst.verificationStatus === 'flagged'
                                  ? 'bg-red-50 text-red-800 border-red-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {VERIFICATION_STATUS_LABELS[inst.verificationStatus] || inst.verificationStatus}
                            </span>
                            {inst.verifiedAt && (
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {inst.verifiedAt.split('T')[0]}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-semibold text-[11px] border ${
                                isArch
                                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                                  : isPub
                                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {isArch ? 'Archived' : isPub ? 'Published' : 'Unpublished'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600">
                            <div className="font-mono">
                              {(inst.createdAt || inst.lastUpdated || '').split('T')[0] || '—'}
                            </div>
                            <div className="text-slate-400 truncate max-w-[140px]">
                              {inst.updatedByName || inst.createdByName || 'Registry'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              <button
                                onClick={() => openInspectModal(inst)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                                title="Inspect details & verification history"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {(isSuperAdmin || isInstitutionAdmin) && (
                                <button
                                  onClick={() => openEditModal(inst)}
                                  className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded"
                                  title="Edit institution"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {(isSuperAdmin || isInstitutionAdmin) &&
                                !isArch &&
                                (inst.verificationStatus === 'draft' ||
                                  inst.verificationStatus === 'rejected' ||
                                  inst.verificationStatus === 'unverified') && (
                                  <button
                                    disabled={isSavingInstitution}
                                    onClick={() => handleLifecycleAction(() => submitForVerification(inst.id, inst.sourceReference?.name))}
                                    className="px-2 py-1 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                    title="Submit for Verification"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Submit</span>
                                  </button>
                                )}

                              {(isSuperAdmin || isVerificationAdmin) && !isArch && (
                                <button
                                  disabled={isSavingInstitution}
                                  onClick={() => openVerificationModal(inst)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                  title="Review & Verify Institution"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                  <span>Verify</span>
                                </button>
                              )}

                              {isSuperAdmin && !isArch && (
                                isPub ? (
                                  <button
                                    disabled={isSavingInstitution}
                                    onClick={() => handleLifecycleAction(() => unpublishInstitution(inst.id))}
                                    className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-slate-200 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                    title="Unpublish from public directory"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    <span>Unpublish</span>
                                  </button>
                                ) : (
                                  <button
                                    disabled={isSavingInstitution}
                                    onClick={() => handleLifecycleAction(() => publishInstitution(inst.id))}
                                    className="px-2 py-1 text-[11px] font-semibold bg-teal-700 hover:bg-teal-800 text-white rounded inline-flex items-center gap-1 disabled:opacity-50"
                                    title="Publish to public directory (requires Verified status)"
                                  >
                                    <Globe className="w-3 h-3" />
                                    <span>Publish</span>
                                  </button>
                                )
                              )}

                              {isSuperAdmin && (
                                isArch ? (
                                  <button
                                    disabled={isSavingInstitution}
                                    onClick={() => handleLifecycleAction(() => restoreInstitution(inst.id))}
                                    className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded inline-flex items-center gap-1 disabled:opacity-50"
                                    title="Restore from archive"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Restore</span>
                                  </button>
                                ) : (
                                  <button
                                    disabled={isSavingInstitution}
                                    onClick={() => {
                                      if (window.confirm(`Archive "${inst.name}"? It will be removed from public visibility and preserved in governance history.`)) {
                                        handleLifecycleAction(() => archiveInstitution(inst.id));
                                      }
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 rounded disabled:opacity-50"
                                    title="Archive institution"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {adminInstitutions.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          No institutions match your current filter or lifecycle view.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {!isLoadingInstitutions && adminInstitutions.length > adminPageSize && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-600">
                <div>
                  Showing{' '}
                  <strong className="font-mono text-slate-900">
                    {(safeInstPage - 1) * adminPageSize + 1}–{Math.min(safeInstPage * adminPageSize, adminInstitutions.length)}
                  </strong>{' '}
                  of <strong className="font-mono text-slate-900">{adminInstitutions.length}</strong> records
                </div>
                <div className="flex items-center gap-2">
                  <button
                    disabled={safeInstPage === 1}
                    onClick={() => setInstPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px]">
                    Page {safeInstPage} / {instTotalPages}
                  </span>
                  <button
                    disabled={safeInstPage === instTotalPages}
                    onClick={() => setInstPage((p) => Math.min(instTotalPages, p + 1))}
                    className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FACULTIES, DEPARTMENTS & COURSES MANAGER */}
        {effectiveTab === 'academics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Structured Curriculum Tree */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-teal-700" />
                    <span>Faculties, Departments & Programmes</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Structured academic hierarchy linked directly to the institution profile.
                  </p>
                </div>

                <select
                  value={effectiveAcademicInstId}
                  onChange={(e) => setSelectedAcademicInstId(e.target.value)}
                  disabled={scopedInstitutions.length <= 1}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium max-w-xs disabled:opacity-70"
                >
                  {scopedInstitutions.length === 0 ? (
                    <option value="">No scoped institutions available</option>
                  ) : (
                    scopedInstitutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.acronym ? `${inst.acronym} — ${inst.name}` : inst.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedAcademicInst?.faculties && selectedAcademicInst.faculties.length > 0 ? (
                <div className="space-y-4">
                  {selectedAcademicInst.faculties.map((fac) => (
                    <div key={fac.id} className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                        <strong className="text-xs font-bold text-slate-900">{fac.name}</strong>
                        <span className="text-[11px] text-slate-500">{fac.departments.length} Dept(s)</span>
                      </div>
                      <div className="p-3 space-y-3">
                        {fac.departments.map((dept) => (
                          <div key={dept.id} className="space-y-1.5">
                            <div className="text-xs font-semibold text-teal-800">{dept.name}</div>
                            <div className="divide-y divide-slate-100 border border-slate-100 rounded">
                              {dept.courses.map((course) => (
                                <div key={course.id} className="px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="font-semibold text-slate-900">
                                      {course.degreeType} {course.name}
                                    </span>
                                    <span className="text-slate-500 block text-[11px]">
                                      {course.accreditationStatus} · {course.durationYears} yrs
                                    </span>
                                  </div>
                                  {course.cutOffMark !== undefined && (
                                    <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                      Cut-Off: {course.cutOffMark}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center border border-dashed border-slate-300 rounded-lg text-xs text-slate-500">
                  No structured faculties or accredited courses catalogued yet for{' '}
                  <strong>{selectedAcademicInst?.name || 'this institution'}</strong>. Use the form on the right to add the first programme record.
                </div>
              )}
            </div>

            {/* Right: Add Structured Course Form */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm h-fit space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add Accredited Programme</h3>
                <p className="text-xs text-slate-500">
                  Creates or attaches to matching Faculty and Department records and persists immediately.
                </p>
              </div>

              <form onSubmit={handleCourseSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Faculty / College Name *</label>
                  <input
                    type="text"
                    value={courseFormData.facultyName}
                    onChange={(e) => setCourseFormData({ ...courseFormData, facultyName: e.target.value })}
                    placeholder="e.g. Faculty of Science"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                  {courseErrors.facultyName && <p className="text-red-600 text-[11px] mt-0.5">{courseErrors.facultyName}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department Name *</label>
                  <input
                    type="text"
                    value={courseFormData.departmentName}
                    onChange={(e) => setCourseFormData({ ...courseFormData, departmentName: e.target.value })}
                    placeholder="e.g. Department of Computer Science"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                  {courseErrors.departmentName && <p className="text-red-600 text-[11px] mt-0.5">{courseErrors.departmentName}</p>}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Course Title *</label>
                    <input
                      type="text"
                      value={courseFormData.courseName}
                      onChange={(e) => setCourseFormData({ ...courseFormData, courseName: e.target.value })}
                      placeholder="e.g. Computer Science"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                    {courseErrors.courseName && <p className="text-red-600 text-[11px] mt-0.5">{courseErrors.courseName}</p>}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Degree</label>
                    <input
                      type="text"
                      value={courseFormData.degreeType}
                      onChange={(e) => setCourseFormData({ ...courseFormData, degreeType: e.target.value })}
                      placeholder="B.Sc."
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Duration (Years)</label>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={courseFormData.durationYears}
                      onChange={(e) => setCourseFormData({ ...courseFormData, durationYears: Number(e.target.value) })}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">UTME Cut-Off</label>
                    <input
                      type="number"
                      min={100}
                      max={400}
                      value={courseFormData.cutOffMark}
                      onChange={(e) => setCourseFormData({ ...courseFormData, cutOffMark: Number(e.target.value) })}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Accreditation Status</label>
                  <input
                    type="text"
                    value={courseFormData.accreditationStatus}
                    onChange={(e) => setCourseFormData({ ...courseFormData, accreditationStatus: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">O&apos;Level Requirement</label>
                  <textarea
                    rows={2}
                    value={courseFormData.oLevelRequirements}
                    onChange={(e) => setCourseFormData({ ...courseFormData, oLevelRequirements: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                {courseErrors.submit && (
                  <p className="text-red-600 text-[11px] bg-red-50 border border-red-200 rounded p-2">
                    {courseErrors.submit}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSavingInstitution || !effectiveAcademicInstId}
                  className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg transition-colors shadow-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isSavingInstitution && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Programme to Institution</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 4: ADMISSION CUT-OFFS (EDITABLE) */}
        {effectiveTab === 'admissions' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Central Admissions Processing System (CAPS) Benchmarks
              </h3>
              <p className="text-xs text-slate-600">
                Inspect and update official UTME cut-off marks, Post-UTME screening fees, deadlines, and Direct Entry rules.
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Institution</th>
                    <th className="py-2.5 px-3">Session</th>
                    <th className="py-2.5 px-3">General Cut-Off</th>
                    <th className="py-2.5 px-3">Post-UTME Fee</th>
                    <th className="py-2.5 px-3">Deadline</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedAdmissionsInstitutions.map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{i.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{i.admissionInfo?.academicSession || 'Not set'}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-teal-800">
                        {i.admissionInfo ? `${i.admissionInfo.generalCutOffMark}` : 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        {i.admissionInfo?.postUtmeFeeNaira !== undefined
                          ? `₦${i.admissionInfo.postUtmeFeeNaira.toLocaleString()}`
                          : 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 font-mono">
                        {i.admissionInfo?.applicationDeadline || 'TBA'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => openAdmissionEditor(i)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 rounded text-[11px] font-semibold"
                        >
                          Edit Cut-off
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedAdmissionsInstitutions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No institutions available in your administrative scope yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {scopedInstitutions.length > adminPageSize && (
              <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
                <span>
                  Showing {(safeAdmissionsPage - 1) * adminPageSize + 1}–{Math.min(safeAdmissionsPage * adminPageSize, scopedInstitutions.length)} of {scopedInstitutions.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={safeAdmissionsPage === 1}
                    onClick={() => setAdmissionsPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px]">
                    Page {safeAdmissionsPage} / {admissionsTotalPages}
                  </span>
                  <button
                    disabled={safeAdmissionsPage === admissionsTotalPages}
                    onClick={() => setAdmissionsPage((p) => Math.min(admissionsTotalPages, p + 1))}
                    className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: NEWS MANAGEMENT */}
        {effectiveTab === 'news' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Education News & Circulars
                </h3>
                <p className="text-xs text-slate-500">
                  Manage official regulatory press releases, admissions announcements, and editorial articles.
                </p>
              </div>
              <button
                onClick={() => {
                  setNewsFormData((prev) => ({
                    ...prev,
                    institutionName: assignedInstitution?.name || prev.institutionName,
                  }));
                  setIsNewsModalOpen(true);
                }}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Publish Circular / News</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {news.map((item) => (
                <div key={item.id} className="p-3.5 text-xs flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className="font-semibold text-teal-800">{item.category}</span>
                    <h4 className="font-bold text-slate-900 text-sm">{item.title}</h4>
                    <p className="text-slate-600">{item.summary}</p>
                    <span className="text-slate-400 font-mono text-[11px]">
                      Published: {item.publishedAt.split('T')[0]} · {item.readTime}
                      {item.institutionName ? ` · ${item.institutionName}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-emerald-700 font-medium whitespace-nowrap bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
                      Live
                    </span>
                    {(isSuperAdmin || isEditor) && (
                      <button
                        onClick={() => {
                          if (window.confirm(`Remove bulletin "${item.title}"?`)) {
                            deleteNewsArticle(item.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 rounded"
                        title="Delete bulletin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5B: AUTOMATED EDUCATION INTELLIGENCE CENTRE */}
        {effectiveTab === 'intelligence' && (isSuperAdmin || isEditor) && (
          <AdminIntelligenceTab showToast={showToast} />
        )}

        {/* TAB 5C: META EARTH (ME) NETWORK STATUS & WALLET SESSIONS */}
        {effectiveTab === 'me_network' && (isSuperAdmin || isVerificationAdmin || isEditor) && (
          <AdminMeNetworkSection />
        )}

        {/* TAB 6: SCHOLARSHIPS MANAGEMENT */}
        {effectiveTab === 'scholarships' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Verified Scholarships & Bursary Opportunities
                </h3>
                <p className="text-xs text-slate-500">
                  Manage verified funding programs, bursaries, and educational grants for Nigerian students.
                </p>
              </div>
              <button
                onClick={() => setIsSchModalOpen(true)}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Opportunity</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {scholarships.map((sch) => {
                const canApprove = isSuperAdmin || isVerificationAdmin;
                const today = new Date().toISOString().split('T')[0];
                const isVerified = Boolean(sch.isVerified && sch.lastVerifiedAt);
                return (
                  <div key={sch.id} className="p-3.5 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <strong className="text-slate-900 text-sm">{sch.title}</strong>
                        <span className="font-mono text-amber-700">Deadline: {sch.deadline}</span>
                      </div>
                      <div className="text-slate-600">
                        {sch.providerName} · {sch.coverage}
                        {sch.eligibleCountries?.length ? ` · Eligible: ${sch.eligibleCountries.join(', ')}` : ''}
                      </div>
                      <div className="text-slate-500 text-[11px] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className={isVerified ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                          {isVerified ? `Verified (${sch.lastVerifiedAt})` : sch.verificationStatus === 'pending_review' ? 'Pending Verification' : 'Unverified / Historical'}
                        </span>
                        <span>Source: {sch.sourceUrl || 'Missing official source URL'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canApprove && !isVerified && sch.sourceUrl && (
                        <button
                          onClick={() =>
                            updateScholarship(sch.id, {
                              isVerified: true,
                              verificationStatus: 'verified',
                              lastVerifiedAt: today,
                            })
                          }
                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[11px] font-semibold"
                        >
                          Approve &amp; Verify
                        </button>
                      )}
                      {canApprove && isVerified && (
                        <button
                          onClick={() =>
                            updateScholarship(sch.id, {
                              isVerified: false,
                              verificationStatus: 'pending_review',
                            })
                          }
                          className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] font-semibold"
                        >
                          Mark Pending
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button
                          onClick={() => {
                            if (window.confirm(`Remove scholarship "${sch.title}"?`)) {
                              deleteScholarship(sch.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 rounded shrink-0"
                          title="Remove scholarship"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 7: DATA ACCURACY REPORTS QUEUE */}
        {effectiveTab === 'reports' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-600" />
                <span>Data Accuracy & Correction Reports</span>
              </h3>
              <p className="text-xs text-slate-500">
                Review public flags on institution cut-offs, accreditation status, fees, or portal URLs before publishing updates.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {dataReports.map((rep) => (
                <div key={rep.id} className="p-4 text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{rep.institutionName}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {rep.category}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                        rep.status === 'resolved'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : rep.status === 'dismissed'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>

                  <p className="text-slate-700 leading-relaxed">{rep.details}</p>

                  {rep.suggestedCorrection && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-600">
                      <strong>Suggested Source / Correction:</strong> {rep.suggestedCorrection}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 font-mono">
                    Reported by {rep.reportedByName} ({rep.reportedByEmail}) · {rep.timestamp}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={reportNotes[rep.id] ?? rep.adminNotes ?? ''}
                      onChange={(e) => setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                      placeholder="Verification notes (optional)..."
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-800"
                    />
                    {(['investigating', 'resolved', 'dismissed'] as DataReport['status'][]).map((st) => (
                      <button
                        key={st}
                        onClick={() => resolveDataReport(rep.id, st, reportNotes[rep.id] ?? rep.adminNotes)}
                        className={`px-2.5 py-1.5 rounded text-[11px] font-semibold capitalize border transition-colors ${
                          rep.status === st
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {dataReports.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No data accuracy reports in the queue.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 8: USERS & RBAC (SUPER ADMIN ONLY) */}
        {effectiveTab === 'users' && isSuperAdmin && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pre-Assign Administrative Role Invite by Google Email
                </h3>
                <p className="text-xs text-slate-600">
                  Invite a Verification Administrator or Institution Administrator by their Google email address. When they sign in with Google, their Cloud Firestore RBAC role activates automatically.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!inviteEmail.trim()) return;
                  setInviteSubmitting(true);
                  const res = await createRoleInvite(
                    inviteEmail.trim(),
                    inviteRole,
                    inviteRole === 'institution_admin' ? inviteInstId || undefined : undefined
                  );
                  setInviteSubmitting(false);
                  if (res.ok) {
                    setInviteEmail('');
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Google Email *</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="verifier@domain.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Role *</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="verification_admin">Verification Administrator</option>
                    <option value="institution_admin">Institution Administrator</option>
                    <option value="editor">Editorial Staff</option>
                    <option value="super_admin">Super Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Institution Scope (if Inst. Admin)</label>
                  <select
                    value={inviteInstId}
                    disabled={inviteRole !== 'institution_admin'}
                    onChange={(e) => setInviteInstId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 disabled:opacity-50"
                  >
                    <option value="">Any / Created by Admin</option>
                    {institutions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.acronym ? `${i.acronym} — ${i.name}` : i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {inviteSubmitting ? 'Saving Invite...' : 'Create Role Invite'}
                </button>
              </form>

              {roleInvites.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                      <tr>
                        <th className="py-2 px-3">Invited Google Email</th>
                        <th className="py-2 px-3">Role</th>
                        <th className="py-2 px-3">Institution Scope</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {roleInvites.map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono text-slate-900">{inv.email}</td>
                          <td className="py-2 px-3 capitalize font-semibold text-teal-800">{inv.role.replace('_', ' ')}</td>
                          <td className="py-2 px-3 text-slate-600">{inv.institutionId || 'Global'}</td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                                inv.status === 'accepted'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{(inv.createdAt || '').split('T')[0] || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Registered User Accounts &amp; Role-Based Access Control (RBAC)
                </h3>
                <p className="text-xs text-slate-600">
                  Update persisted Firestore roles for users who have signed in via Google Authentication.
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Full Name</th>
                      <th className="py-2.5 px-3">Email Address</th>
                      <th className="py-2.5 px-3">Assigned Role</th>
                      <th className="py-2.5 px-3">Affiliation / Scope</th>
                      <th className="py-2.5 px-3 text-right">Change Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((user) => (
                      <tr key={user.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {user.fullName}
                          {user.id === currentUser.id && (
                            <span className="ml-1.5 text-[10px] text-teal-700 font-bold bg-teal-50 px-1.5 py-0.5 rounded">You</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">{user.email}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold capitalize text-slate-900">{user.role.replace('_', ' ')}</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {user.institutionId ? institutions.find((i) => i.id === user.institutionId)?.acronym || user.institutionId : 'Global'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <select
                            value={user.role}
                            onChange={(e) => updateUserRole(user.id, e.target.value as UserRole, user.institutionId)}
                            className="text-xs bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-600"
                          >
                            <option value="super_admin">Super Admin</option>
                            <option value="verification_admin">Verification Admin</option>
                            <option value="institution_admin">Institution Admin</option>
                            <option value="editor">Editor</option>
                            <option value="contributor">Contributor</option>
                            <option value="lecturer">Lecturer</option>
                            <option value="student">Student</option>
                            <option value="parent">Parent</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Firestore Security Rules Permission Scopes
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {[
                    { role: 'super_admin', title: 'Super Administrator', desc: 'Full governance authority: create, edit, verify, publish, unpublish, archive, and manage RBAC roles.' },
                    { role: 'verification_admin', title: 'Verification Administrator', desc: 'Reviews pending institution submissions, records official source audits, and approves or rejects records.' },
                    { role: 'institution_admin', title: 'Institution Administrator', desc: 'Creates institution drafts, edits assigned/own records, manages courses/cut-offs, and submits for verification.' },
                    { role: 'student', title: 'Public Visitor / Student', desc: 'Read-only access to Published institutions. Blocked by database rules from drafts, audit logs, or publishing.' },
                  ].map((r) => (
                    <div key={r.role} className="border border-slate-200 rounded-lg p-3 space-y-0.5">
                      <strong className="text-slate-900 text-xs block">{r.title}</strong>
                      <p className="text-slate-500 text-[11px]">{r.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: AUDIT LOGS (SUPER ADMIN & VERIFICATION ADMIN) */}
        {effectiveTab === 'audit' && (isSuperAdmin || isVerificationAdmin) && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                System Audit Logs (Cloud Firestore)
              </h3>
              <p className="text-xs text-slate-500">
                Immutable database trail of institution creations, edits, verification requests, approvals, rejections, publications, and unpublications.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Administrator</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Institution / Entity ID</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 font-mono text-[11px]">
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{log.timestamp}</td>
                      <td className="py-2.5 px-3 text-slate-800">
                        {log.actorName ? `${log.actorName} (${log.actorEmail})` : log.actorEmail}{' '}
                        <span className="text-slate-400">[{log.actorRole}]</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-teal-800">{log.action}</td>
                      <td className="py-2.5 px-3 text-slate-700">{log.entityType} ({log.entityId})</td>
                      <td className="py-2.5 px-3 text-slate-600 font-sans text-xs">{log.details}</td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 font-sans">
                        No audit log events recorded in Cloud Firestore yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 10: SCHOOL UPDATE SUBMISSIONS & REGISTRAR QUEUE */}
        {effectiveTab === 'registrar_requests' && isSuperAdmin && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Submitted School Information &amp; Update Forms
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review details submitted by school officials and contributors. Load any submission directly into the School Editor or publish approved updates straight to the live registry.
                </p>
              </div>
              <button
                onClick={() => void loadRegistrarAndProposalQueues()}
                disabled={loadingRequestsTab}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRequestsTab ? 'animate-spin' : ''}`} />
                <span>Refresh Queue</span>
              </button>
            </div>

            {/* PANEL 1: SUBMITTED SCHOOL FORMS & UPDATES */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-teal-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    School Update &amp; Addition Submissions ({changeProposals.length})
                  </h3>
                </div>
                <span className="text-xs text-amber-700 font-semibold">
                  {pendingPropCount} awaiting review
                </span>
              </div>

              {loadingRequestsTab && changeProposals.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                  <span>Loading submitted school forms from Cloud Firestore...</span>
                </div>
              ) : changeProposals.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No school information or update forms have been submitted yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {changeProposals.map((prop) => {
                    const isBusy = processingProposalId === prop.id;
                    const noteValue = proposalReviewNotes[prop.id] ?? prop.reviewedNotes ?? '';
                    const isNewSchoolSubmission = Boolean(
                      prop.isNewInstitution || prop.institutionId === NEW_INSTITUTION_SUBMISSION_ID
                    );
                    const handleProposalDecision = async (decision: 'approved' | 'rejected') => {
                      setProcessingProposalId(prop.id);
                      try {
                        const baselineInst = !isNewSchoolSubmission
                          ? institutions.find((i) => i.id === prop.institutionId)
                          : undefined;
                        await reviewInstitutionChangeProposal(
                          prop,
                          decision,
                          noteValue,
                          baselineInst,
                          currentUser
                        );
                        await refreshInstitutions();
                        await loadRegistrarAndProposalQueues();
                        showToast(
                          decision === 'approved'
                            ? isNewSchoolSubmission
                              ? `Marked "${prop.institutionName}" submission approved. Click Open in School Editor if you still need to add and publish the school record.`
                              : `Applied updates for ${prop.institutionName} to the live registry.`
                            : `Rejected submission for ${prop.institutionName}.`,
                          decision === 'approved' ? 'success' : 'warning'
                        );
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : 'Unable to process school submission.',
                          'warning'
                        );
                      } finally {
                        setProcessingProposalId(null);
                      }
                    };

                    const updateEntries = Object.entries(prop.proposedUpdates || {}).filter(
                      ([, v]) => v !== undefined && v !== ''
                    );

                    return (
                      <div
                        key={prop.id}
                        className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/70 space-y-3"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900">
                                {prop.institutionName}
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  isNewSchoolSubmission
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-slate-200 text-slate-800'
                                }`}
                              >
                                {isNewSchoolSubmission ? 'New / Unlisted School' : 'Update Existing School'}
                              </span>
                              {prop.domainMatched && (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                                  Domain Matched
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                                  prop.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : prop.status === 'rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {prop.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              Submitted by <strong>{prop.proposerName}</strong>
                              {prop.officialTitle ? ` (${prop.officialTitle})` : ''} ·{' '}
                              <span className="font-mono">{prop.officialEmail || prop.proposerEmail}</span>
                              {prop.officialPhone ? ` · ${prop.officialPhone}` : ''} ·{' '}
                              {prop.createdAt ? new Date(prop.createdAt).toLocaleString() : 'Recent'}
                            </p>
                          </div>

                          {prop.verificationImageData && (
                            <button
                              type="button"
                              onClick={() => setPreviewImageModal(prop.verificationImageData || null)}
                              className="group shrink-0 border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm hover:border-teal-600 transition-colors self-start"
                              title="Click to inspect attached circular or verification photo"
                            >
                              <img
                                src={prop.verificationImageData}
                                alt={`${prop.institutionName} supporting document`}
                                className="w-24 h-16 object-cover"
                              />
                              <span className="block text-[10px] font-semibold text-slate-700 py-0.5 px-2 bg-slate-50 group-hover:bg-teal-50 group-hover:text-teal-800">
                                Inspect Attachment
                              </span>
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                          <strong className="text-slate-900">Submission Summary:</strong> {prop.summary}
                        </p>

                        {prop.newInstitutionMeta && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-sky-50/70 border border-sky-200 rounded-lg p-3 text-xs">
                            {prop.newInstitutionMeta.acronym && (
                              <div>
                                <span className="text-[11px] font-semibold text-slate-500 block">Acronym</span>
                                <span className="text-slate-900 font-medium">{prop.newInstitutionMeta.acronym}</span>
                              </div>
                            )}
                            {prop.newInstitutionMeta.state && (
                              <div>
                                <span className="text-[11px] font-semibold text-slate-500 block">State</span>
                                <span className="text-slate-900 font-medium">{prop.newInstitutionMeta.state}</span>
                              </div>
                            )}
                            {prop.newInstitutionMeta.city && (
                              <div>
                                <span className="text-[11px] font-semibold text-slate-500 block">City / LGA</span>
                                <span className="text-slate-900 font-medium">
                                  {prop.newInstitutionMeta.city}
                                  {prop.newInstitutionMeta.lga ? ` (${prop.newInstitutionMeta.lga})` : ''}
                                </span>
                              </div>
                            )}
                            {prop.newInstitutionMeta.ownership && (
                              <div>
                                <span className="text-[11px] font-semibold text-slate-500 block">Ownership / Type</span>
                                <span className="text-slate-900 font-medium">
                                  {prop.newInstitutionMeta.ownership}
                                  {prop.newInstitutionMeta.level
                                    ? ` · ${EDUCATION_LEVEL_LABELS[prop.newInstitutionMeta.level as InstitutionLevel] || prop.newInstitutionMeta.level}`
                                    : ''}
                                </span>
                              </div>
                            )}
                            {prop.newInstitutionMeta.accreditationBody && (
                              <div className="col-span-2 sm:col-span-4">
                                <span className="text-[11px] font-semibold text-slate-500 block">Regulatory Body</span>
                                <span className="text-slate-900 font-medium">{prop.newInstitutionMeta.accreditationBody}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {updateEntries.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white border border-slate-200 rounded-lg p-3 text-xs">
                            {updateEntries.map(([field, val]) => (
                              <div key={field} className="space-y-0.5 min-w-0">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                  {field}
                                </span>
                                {field === 'admissionInfo' && typeof val === 'object' && val !== null ? (
                                  <div className="text-slate-800 space-y-0.5">
                                    <div>
                                      Session: <strong>{(val as any).academicSession}</strong> · Cut-Off:{' '}
                                      <strong>{(val as any).generalCutOffMark}</strong> · Fee: ₦
                                      {(val as any).postUtmeFeeNaira ?? 0}
                                    </div>
                                    {(val as any).applicationDeadline && (
                                      <div>Deadline: {(val as any).applicationDeadline}</div>
                                    )}
                                    {(val as any).admissionPortalUrl && (
                                      <div className="truncate font-mono text-[11px]">
                                        {(val as any).admissionPortalUrl}
                                      </div>
                                    )}
                                    {(val as any).guidelines && (
                                      <div className="text-slate-600">{(val as any).guidelines}</div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-slate-800 break-words">
                                    {typeof val === 'object' && val !== null
                                      ? JSON.stringify(val)
                                      : String(val)}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-slate-200">
                          <input
                            type="text"
                            value={noteValue}
                            onChange={(e) =>
                              setProposalReviewNotes((prev) => ({
                                ...prev,
                                [prop.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional decision note visible to the submitter..."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => loadSubmissionIntoEditor(prop)}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Open in School Editor</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || prop.status === 'approved'}
                              onClick={() => void handleProposalDecision('approved')}
                              className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isNewSchoolSubmission
                                  ? 'Mark Approved'
                                  : 'Accept & Apply to Live School'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || prop.status === 'rejected'}
                              onClick={() => void handleProposalDecision('rejected')}
                              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* PANEL 2: LEGACY ACCESS APPLICATIONS (SHOWN ONLY IF HISTORICAL ITEMS EXIST) */}
            {accessRequests.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Legacy Registrar Access Applications ({accessRequests.length})
                    </h3>
                  </div>
                  <span className="text-xs text-amber-700 font-semibold">
                    {pendingReqCount} awaiting verification
                  </span>
                </div>

                <div className="space-y-4">
                  {accessRequests.map((req) => {
                    const isBusy = processingRequestId === req.id;
                    const noteValue = requestReviewNotes[req.id] ?? req.adminNotes ?? '';
                    const handleReqAction = async (decision: 'call_scheduled' | 'approved' | 'rejected') => {
                      setProcessingRequestId(req.id);
                      try {
                        await reviewRegistrarAccessRequest(req, decision, noteValue, currentUser);
                        showToast(
                          decision === 'approved'
                            ? `Scoped access granted for ${req.institutionName}.`
                            : decision === 'call_scheduled'
                              ? `Verification call marked as scheduled with ${req.applicantName}.`
                              : `Request rejected for ${req.institutionName}.`,
                          decision === 'rejected' ? 'warning' : 'success'
                        );
                        await loadRegistrarAndProposalQueues();
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : 'Unable to update access request.',
                          'warning'
                        );
                      } finally {
                        setProcessingRequestId(null);
                      }
                    };

                    return (
                      <div
                        key={req.id}
                        className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/70 space-y-4"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-2 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {req.institutionName}
                              </span>
                              {req.domainMatched ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                                  Domain Verified
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-semibold">
                                  Manual Domain Check
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                                  req.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : req.status === 'rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : req.status === 'call_scheduled'
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {req.status.replace('_', ' ')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-700">
                              <div>
                                <span className="text-slate-500">Applicant:</span>{' '}
                                <strong>{req.applicantName}</strong> ({req.officialTitle})
                              </div>
                              <div>
                                <span className="text-slate-500">Official Email:</span>{' '}
                                <span className="font-mono">{req.officialEmail}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Google Sign-In:</span>{' '}
                                <span className="font-mono">{req.applicantGoogleEmail}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Phone:</span>{' '}
                                <span className="font-mono">{req.officialPhone}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                <span>
                                  Call: <strong>{req.preferredCallDate || 'TBD'}</strong> ·{' '}
                                  {req.preferredCallTimeWat || 'Flexible'} WAT ({req.callChannel})
                                </span>
                              </div>
                              {req.institutionWebsite && (
                                <div className="flex items-center gap-1 truncate">
                                  <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <a
                                    href={
                                      req.institutionWebsite.startsWith('http')
                                        ? req.institutionWebsite
                                        : `https://${req.institutionWebsite}`
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-teal-700 hover:underline inline-flex items-center gap-1 truncate"
                                  >
                                    <span>{req.institutionWebsite}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              )}
                            </div>

                            {req.authorizationNotes && (
                              <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-2.5">
                                <strong className="text-slate-800">Authorization Statement:</strong>{' '}
                                {req.authorizationNotes}
                              </p>
                            )}
                          </div>

                          {req.verificationImageData && (
                            <div className="shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewImageModal(req.verificationImageData || null)}
                                className="group relative border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm hover:border-teal-600 transition-colors"
                                title="Click to inspect full verification document/ID photo"
                              >
                                <img
                                  src={req.verificationImageData}
                                  alt={`${req.applicantName} verification document`}
                                  className="w-28 h-20 object-cover"
                                />
                                <span className="block text-[10px] font-semibold text-slate-700 py-1 px-2 bg-slate-50 group-hover:bg-teal-50 group-hover:text-teal-800">
                                  Inspect ID Photo
                                </span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-slate-200">
                          <input
                            type="text"
                            value={noteValue}
                            onChange={(e) =>
                              setRequestReviewNotes((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional call confirmation timestamp or verification note..."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReqAction('call_scheduled')}
                              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                              <span>Schedule Call</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || req.status === 'approved'}
                              onClick={() => void handleReqAction('approved')}
                              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Scoped Access</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || req.status === 'rejected'}
                              onClick={() => void handleReqAction('rejected')}
                              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

      </div>

      {/* 6-SECTION INSTITUTION ADD / EDIT MODAL */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full p-6 space-y-5 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingInstId ? 'Edit Institution Registry Record' : 'Register New Educational Institution'}
                </h3>
                <p className="text-xs text-slate-500">
                  New institutions are created as Draft or Pending Verification and remain unpublished until verified by a Super Administrator.
                </p>
              </div>
              <button
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formSubmitError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{formSubmitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6 text-xs">
              {/* SECTION 1: BASIC INFORMATION */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  1. Basic Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Institution Name *</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Obafemi Awolowo University"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                    />
                    {formErrors.name && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.name}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Common Name (Optional)</label>
                    <input
                      type="text"
                      value={formData.commonName}
                      onChange={(e) => setFormData({ ...formData, commonName: e.target.value })}
                      placeholder="e.g. Great Ife"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Abbreviation / Acronym</label>
                    <input
                      type="text"
                      value={formData.acronym}
                      onChange={(e) => setFormData({ ...formData, acronym: e.target.value })}
                      placeholder="e.g. OAU"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Year Established *</label>
                    <input
                      type="number"
                      value={formData.establishmentYear}
                      onChange={(e) => setFormData({ ...formData, establishmentYear: Number(e.target.value) })}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono"
                    />
                    {formErrors.establishmentYear && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.establishmentYear}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Institution Description *</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    placeholder="Factual institutional overview, mandate, founding charter, and flagship colleges..."
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                  {formErrors.description && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.description}</p>}
                </div>
              </div>

              {/* SECTION 2: INSTITUTION CLASSIFICATION */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  2. Institution Classification
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Institution Category *</label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value as InstitutionCategory })}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {Object.entries(INSTITUTION_CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Education Level *</label>
                    <select
                      value={formData.level}
                      onChange={(e) => {
                        const lvl = e.target.value as InstitutionLevel;
                        setFormData({
                          ...formData,
                          level: lvl,
                          category: inferCategoryFromLevel(lvl),
                        });
                      }}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {Object.entries(EDUCATION_LEVEL_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Ownership *</label>
                    <select
                      value={formData.ownership}
                      onChange={(e) => setFormData({ ...formData, ownership: e.target.value as OwnershipType })}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      <option value="Federal">Federal</option>
                      <option value="State">State</option>
                      <option value="Private">Private</option>
                      <option value="Missionary">Missionary</option>
                      <option value="Community">Community</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 3: LOCATION */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  3. Location
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">State / FCT *</label>
                    <select
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {NIGERIAN_STATES.map((s) => (
                        <option key={s.code} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                    {formErrors.state && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.state}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Local Government Area (LGA) *</label>
                    <input
                      type="text"
                      list="lga-suggestions"
                      value={formData.lga}
                      onChange={(e) => setFormData({ ...formData, lga: e.target.value })}
                      placeholder="Select or type LGA"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    <datalist id="lga-suggestions">
                      {selectedStateLgas.map((lga) => (
                        <option key={lga} value={lga} />
                      ))}
                    </datalist>
                    {formErrors.lga && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.lga}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">City / Town *</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="e.g. Ile-Ife"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    {formErrors.city && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.city}</p>}
                  </div>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Physical Campus Address *</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="e.g. University Road, Akoka, Yaba, Lagos"
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                  {formErrors.address && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.address}</p>}
                </div>
              </div>

              {/* SECTION 4: CONTACT INFORMATION */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  4. Contact Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Website</label>
                    <input
                      type="url"
                      value={formData.websiteUrl}
                      onChange={(e) => setFormData({ ...formData, websiteUrl: e.target.value })}
                      placeholder="https://institution.edu.ng"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    {formErrors.websiteUrl && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.websiteUrl}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="admissions@institution.edu.ng"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    {formErrors.email && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.email}</p>}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Telephone</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+234 ..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 5: ACCREDITATION AND VERIFICATION */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  5. Accreditation and Verification
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Accreditation Body</label>
                    <input
                      type="text"
                      value={formData.accreditationBody}
                      onChange={(e) => setFormData({ ...formData, accreditationBody: e.target.value })}
                      placeholder="NUC / NBTE / NCCE / State MoE"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Accreditation Status</label>
                    <input
                      type="text"
                      value={formData.accreditationStatus}
                      onChange={(e) => setFormData({ ...formData, accreditationStatus: e.target.value })}
                      placeholder="e.g. Full Institutional Charter"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Charter / Accreditation Ref</label>
                    <input
                      type="text"
                      value={formData.accreditationReference}
                      onChange={(e) => setFormData({ ...formData, accreditationReference: e.target.value })}
                      placeholder="e.g. NUC/GOV/1962/04"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      {editingInstId ? 'Current Verification State' : 'Initial Workflow Status'}
                    </label>
                    {editingInstId ? (
                      <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-medium">
                        {VERIFICATION_STATUS_LABELS[formData.verificationStatus] || formData.verificationStatus}
                      </div>
                    ) : (
                      <select
                        value={formData.verificationStatus}
                        onChange={(e) => setFormData({ ...formData, verificationStatus: e.target.value as VerificationStatus })}
                        className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        <option value="draft">Draft (Internal Only)</option>
                        <option value="pending_verification">Pending Verification</option>
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Source Reference</label>
                    <input
                      type="text"
                      value={formData.sourceName}
                      onChange={(e) => setFormData({ ...formData, sourceName: e.target.value })}
                      placeholder="e.g. NUC Approved Universities List"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Official Source URL</label>
                    <input
                      type="url"
                      value={formData.sourceUrl}
                      onChange={(e) => setFormData({ ...formData, sourceUrl: e.target.value })}
                      placeholder="https://nuc.edu.ng/..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                    {formErrors.sourceUrl && <p className="text-red-600 text-[11px] mt-0.5">{formErrors.sourceUrl}</p>}
                  </div>
                </div>
              </div>

              {/* SECTION 6: MEDIA AND BRANDING */}
              <div className="space-y-3 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  6. Media, Branding & Leadership
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Institution Logo URL</label>
                    <input
                      type="url"
                      value={formData.logoUrl}
                      onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
                      placeholder="https://.../logo.png"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Campus Cover Image URL</label>
                    <input
                      type="url"
                      value={formData.coverImageUrl}
                      onChange={(e) => setFormData({ ...formData, coverImageUrl: e.target.value })}
                      placeholder="https://.../campus.jpg"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
                {(formData.logoUrl || formData.coverImageUrl) && (
                  <div className="flex items-center gap-4 pt-1">
                    {formData.logoUrl && (
                      <img
                        src={resolveImageUrl(formData.logoUrl)}
                        alt="Logo preview"
                        className="w-12 h-12 rounded-lg object-contain border border-slate-300 bg-white p-1"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    {formData.coverImageUrl && (
                      <img
                        src={resolveImageUrl(formData.coverImageUrl)}
                        alt="Cover preview"
                        className="h-12 w-28 rounded-lg object-cover border border-slate-300"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Motto</label>
                    <input
                      type="text"
                      value={formData.motto}
                      onChange={(e) => setFormData({ ...formData, motto: e.target.value })}
                      placeholder="e.g. For Learning and Culture"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Principal / VC / Rector</label>
                    <input
                      type="text"
                      value={formData.chancellorOrPrincipal}
                      onChange={(e) => setFormData({ ...formData, chancellorOrPrincipal: e.target.value })}
                      placeholder="e.g. Prof. A. B. Bamgbose"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">School Fees Estimate</label>
                    <input
                      type="text"
                      value={formData.schoolFees}
                      onChange={(e) => setFormData({ ...formData, schoolFees: e.target.value })}
                      placeholder="Leave empty if unverified"
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  disabled={isSavingInstitution}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-medium disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingInstitution}
                  className="px-5 py-2 bg-teal-700 text-white rounded-lg hover:bg-teal-800 font-semibold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSavingInstitution && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {editingInstId
                      ? 'Save Changes'
                      : formData.verificationStatus === 'pending_verification'
                        ? 'Submit Institution for Verification'
                        : 'Create Draft Institution'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAILS INSPECTOR MODAL */}
      {inspectingInst && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b border-slate-200 pb-3 gap-4">
              <div>
                <div className="text-[11px] font-mono text-slate-500">ID: {inspectingInst.id} · Slug: {inspectingInst.slug}</div>
                <h3 className="text-lg font-bold text-slate-900">{inspectingInst.name}</h3>
                <p className="text-xs text-slate-500">
                  {INSTITUTION_CATEGORY_LABELS[inspectingInst.category]} · {EDUCATION_LEVEL_LABELS[inspectingInst.level]} · {inspectingInst.ownership}
                </p>
              </div>
              <button onClick={() => setInspectingInstId(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const comp = getInstitutionCompleteness(inspectingInst);
              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div>
                      <span className="text-slate-500 block">Verification Status</span>
                      <strong className="text-slate-900">
                        {VERIFICATION_STATUS_LABELS[inspectingInst.verificationStatus] || inspectingInst.verificationStatus}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Publication Status</span>
                      <strong className="text-slate-900">
                        {PUBLICATION_STATUS_LABELS[inspectingInst.publicationStatus] || inspectingInst.publicationStatus}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Completeness</span>
                      <strong className="text-slate-900 font-mono">{comp.score}/{comp.total} checks</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Created By</span>
                      <strong className="text-slate-900">{inspectingInst.createdByName || 'Seed Registry'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Last Updated By</span>
                      <strong className="text-slate-900">{inspectingInst.updatedByName || 'Seed Registry'} ({inspectingInst.lastUpdated})</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Verified By</span>
                      <strong className="text-slate-900">
                        {inspectingInst.verifiedByName || 'Not yet verified'}
                        {inspectingInst.verifiedAt ? ` (${inspectingInst.verifiedAt.split('T')[0]})` : ''}
                      </strong>
                    </div>
                  </div>

                  {!comp.isComplete && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                      <strong className="text-amber-900 block mb-1">Missing Recommended Fields:</strong>
                      <div className="text-amber-800">{comp.missingFields.join(' · ')}</div>
                    </div>
                  )}

                  {(inspectingInst.formerNames?.length || inspectingInst.isHistorical || inspectingInst.successorName || inspectingInst.operationalStatusNote) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                      <strong className="text-slate-800 block">Lineage & Regulatory Status Notes</strong>
                      {inspectingInst.formerNames && inspectingInst.formerNames.length > 0 && (
                        <div className="text-slate-600">
                          <strong>Former Name(s):</strong> {inspectingInst.formerNames.join('; ')}
                        </div>
                      )}
                      {inspectingInst.isHistorical && (
                        <div className="text-amber-800 font-medium">
                          Historical / Converted Institution Record
                          {inspectingInst.successorName ? ` → Successor: ${inspectingInst.successorName}` : ''}
                        </div>
                      )}
                      {inspectingInst.operationalStatusNote && (
                        <div className="text-slate-700">{inspectingInst.operationalStatusNote}</div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <strong className="text-slate-800 block">Location & Contact</strong>
                    <div className="text-slate-600">
                      Address: {inspectingInst.address || 'Not provided'} ({inspectingInst.city}, {inspectingInst.lga || 'N/A'}, {inspectingInst.state})
                    </div>
                    <div className="text-slate-600">
                      Email: {inspectingInst.email || 'Not provided'} · Tel: {inspectingInst.phone || 'Not provided'} · Web: {inspectingInst.websiteUrl || 'Not provided'}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <strong className="text-slate-800 block">Verification History (Database Subcollection)</strong>
                    {loadingInspectHistory ? (
                      <div className="flex items-center gap-2 text-slate-500 py-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                        <span>Loading verification records...</span>
                      </div>
                    ) : inspectedHistory.length > 0 ? (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {inspectedHistory.map((vr) => (
                          <div key={vr.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
                            <div className="flex justify-between font-semibold text-slate-800">
                              <span>Status: {VERIFICATION_STATUS_LABELS[vr.status] || vr.status} — {vr.reviewerName}</span>
                              <span className="font-mono text-slate-500">{vr.timestamp}</span>
                            </div>
                            <div className="text-slate-600 mt-0.5">Source: {vr.sourceUsed}</div>
                            {vr.notes && <div className="text-slate-500 mt-0.5">Notes: {vr.notes}</div>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500 italic">No verification review entries recorded yet.</p>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
                    <button
                      onClick={() => {
                        setInspectingInstId(null);
                        openInstitutionProfile(inspectingInst.id);
                      }}
                      className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-semibold"
                    >
                      Open Profile Preview
                    </button>
                    {(isSuperAdmin || isInstitutionAdmin) && (
                      <button
                        onClick={() => {
                          setInspectingInstId(null);
                          openEditModal(inspectingInst);
                        }}
                        className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold"
                      >
                        Edit Record
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* VERIFICATION REVIEW MODAL (SUPER ADMIN & VERIFICATION ADMIN) */}
      {verifyingInst && (isSuperAdmin || isVerificationAdmin) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Verify Institution Record</h3>
                <p className="text-xs text-slate-500">{verifyingInst.name}</p>
              </div>
              <button onClick={() => setVerifyingInstId(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {verifyError && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
                {verifyError}
              </div>
            )}

            <form onSubmit={handleVerifySubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Verification Decision *</label>
                <select
                  value={verifyStatus}
                  onChange={(e) => setVerifyStatus(e.target.value as VerificationStatus)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="verified">Verified (Meets Statutory Charter)</option>
                  <option value="pending_verification">Keep Pending Verification</option>
                  <option value="rejected">Rejected (Fails Verification / Unpublish)</option>
                  <option value="flagged">Flagged for Investigation</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Official Source Used for Verification *</label>
                <input
                  type="text"
                  value={verifySource}
                  onChange={(e) => setVerifySource(e.target.value)}
                  placeholder="e.g. NUC Approved Universities Registry / Federal Ministry Gazette"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Verification Notes (Optional)</label>
                <textarea
                  rows={3}
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Document charter details, date checked, or discrepancies found..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVerifyingInstId(null)}
                  disabled={isSavingInstitution}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingInstitution}
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSavingInstitution && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Commit Verification Record</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMISSION CUT-OFF EDITOR MODAL */}
      {editingAdmissionInstId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Update Admission & JAMB Cut-Off Rules
                </h3>
                <p className="text-xs text-slate-500">
                  {institutions.find((i) => i.id === editingAdmissionInstId)?.name}
                </p>
              </div>
              <button onClick={() => setEditingAdmissionInstId(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdmissionSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Academic Session</label>
                  <input
                    type="text"
                    value={admissionFormData.academicSession}
                    onChange={(e) => setAdmissionFormData({ ...admissionFormData, academicSession: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">UTME Cut-Off *</label>
                  <input
                    type="number"
                    value={admissionFormData.generalCutOffMark}
                    onChange={(e) => setAdmissionFormData({ ...admissionFormData, generalCutOffMark: Number(e.target.value) })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                  {admissionErrors.generalCutOffMark && (
                    <p className="text-red-600 text-[11px] mt-0.5">{admissionErrors.generalCutOffMark}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Post-UTME Fee (₦)</label>
                  <input
                    type="number"
                    value={admissionFormData.postUtmeFeeNaira}
                    onChange={(e) => setAdmissionFormData({ ...admissionFormData, postUtmeFeeNaira: Number(e.target.value) })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Application Deadline (Optional)</label>
                <input
                  type="text"
                  value={admissionFormData.applicationDeadline}
                  onChange={(e) => setAdmissionFormData({ ...admissionFormData, applicationDeadline: e.target.value })}
                  placeholder="e.g. 2026-08-31"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Direct Entry Requirements</label>
                <input
                  type="text"
                  value={admissionFormData.directEntryInfo}
                  onChange={(e) => setAdmissionFormData({ ...admissionFormData, directEntryInfo: e.target.value })}
                  placeholder="e.g. Upper Credit ND/HND or JUPEB/A-Level..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Screening Guidelines *</label>
                <textarea
                  rows={3}
                  value={admissionFormData.guidelines}
                  onChange={(e) => setAdmissionFormData({ ...admissionFormData, guidelines: e.target.value })}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
                {admissionErrors.guidelines && (
                  <p className="text-red-600 text-[11px] mt-0.5">{admissionErrors.guidelines}</p>
                )}
              </div>

              {admissionErrors.submit && (
                <p className="text-red-600 text-[11px] bg-red-50 border border-red-200 rounded p-2">
                  {admissionErrors.submit}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingAdmissionInstId(null)}
                  disabled={isSavingInstitution}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingInstitution}
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSavingInstitution && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Cut-Off Rules</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEWS ADD MODAL */}
      {isNewsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 my-8">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Publish Education Circular / News Report
              </h3>
              <button onClick={() => setIsNewsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleNewsSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Headline / Report Title *</label>
                <input
                  type="text"
                  value={newsFormData.title}
                  onChange={(e) => setNewsFormData({ ...newsFormData, title: e.target.value })}
                  placeholder="e.g. JAMB Directs Tertiary Institutions on Strict Compliance with 2026 CAPS Quotas"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {newsFormErrors.title && <p className="text-red-600 text-[11px] mt-0.5">{newsFormErrors.title}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Category *</label>
                  <select
                    value={newsFormData.category}
                    onChange={(e) => setNewsFormData({ ...newsFormData, category: e.target.value as NewsArticle['category'] })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Admissions">Admissions</option>
                    <option value="Academic Calendar">Academic Calendar</option>
                    <option value="Research">Research</option>
                    <option value="Policy">Policy</option>
                    <option value="Convocation">Convocation</option>
                    <option value="Scholarships">Scholarships</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Affiliated Institution</label>
                  <input
                    type="text"
                    value={newsFormData.institutionName}
                    disabled={isInstitutionAdmin && Boolean(assignedInstitution)}
                    onChange={(e) => setNewsFormData({ ...newsFormData, institutionName: e.target.value })}
                    placeholder="e.g. University of Lagos"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 disabled:opacity-70"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Executive Summary *</label>
                <textarea
                  value={newsFormData.summary}
                  onChange={(e) => setNewsFormData({ ...newsFormData, summary: e.target.value })}
                  rows={2}
                  placeholder="Short 1-2 sentence lead summary of this bulletin..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {newsFormErrors.summary && <p className="text-red-600 text-[11px] mt-0.5">{newsFormErrors.summary}</p>}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Full Report Content *</label>
                <textarea
                  value={newsFormData.content}
                  onChange={(e) => setNewsFormData({ ...newsFormData, content: e.target.value })}
                  rows={4}
                  placeholder="Comprehensive editorial copy or official senate resolution details..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {newsFormErrors.content && <p className="text-red-600 text-[11px] mt-0.5">{newsFormErrors.content}</p>}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewsModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold shadow-sm"
                >
                  Publish Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHOLARSHIP ADD MODAL */}
      {isSchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 my-8">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Publish Verified Scholarship Opportunity
              </h3>
              <button onClick={() => setIsSchModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSchSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Scholarship Title *</label>
                <input
                  type="text"
                  value={schFormData.title}
                  onChange={(e) => setSchFormData({ ...schFormData, title: e.target.value })}
                  placeholder="e.g. Chevron Nigeria National University Scholarship Scheme"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {schFormErrors.title && <p className="text-red-600 text-[11px] mt-0.5">{schFormErrors.title}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Provider / Sponsor Name *</label>
                  <input
                    type="text"
                    value={schFormData.providerName}
                    onChange={(e) => setSchFormData({ ...schFormData, providerName: e.target.value })}
                    placeholder="e.g. Chevron Nigeria Limited"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                  {schFormErrors.providerName && <p className="text-red-600 text-[11px] mt-0.5">{schFormErrors.providerName}</p>}
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Funding Category *</label>
                  <select
                    value={schFormData.providerType}
                    onChange={(e) => setSchFormData({ ...schFormData, providerType: e.target.value as Scholarship['providerType'] })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Federal Government">Federal Government</option>
                    <option value="Corporate Foundation">Corporate Foundation</option>
                    <option value="State Government">State Government</option>
                    <option value="International Agency">International Agency</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Coverage Scope *</label>
                  <input
                    type="text"
                    value={schFormData.coverage}
                    onChange={(e) => setSchFormData({ ...schFormData, coverage: e.target.value })}
                    placeholder="e.g. ₦250,000 per academic session"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Application Deadline *</label>
                  <input
                    type="date"
                    value={schFormData.deadline}
                    onChange={(e) => setSchFormData({ ...schFormData, deadline: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Official Application URL *</label>
                <input
                  type="url"
                  value={schFormData.applicationUrl}
                  onChange={(e) => setSchFormData({ ...schFormData, applicationUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {schFormErrors.applicationUrl && <p className="text-red-600 text-[11px] mt-0.5">{schFormErrors.applicationUrl}</p>}
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Official Information Source URL *</label>
                <input
                  type="url"
                  value={schFormData.sourceUrl}
                  onChange={(e) => setSchFormData({ ...schFormData, sourceUrl: e.target.value })}
                  placeholder="https://official-provider.org/announcement"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
                {schFormErrors.sourceUrl && <p className="text-red-600 text-[11px] mt-0.5">{schFormErrors.sourceUrl}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Eligible Countries</label>
                  <input
                    type="text"
                    value={schFormData.eligibleCountriesText}
                    onChange={(e) => setSchFormData({ ...schFormData, eligibleCountriesText: e.target.value })}
                    placeholder="Nigeria, Ghana"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Study Destination</label>
                  <input
                    type="text"
                    value={schFormData.studyDestinationText}
                    onChange={(e) => setSchFormData({ ...schFormData, studyDestinationText: e.target.value })}
                    placeholder="United Kingdom"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Verification Date</label>
                  <input
                    type="date"
                    value={schFormData.lastVerifiedAt}
                    onChange={(e) => setSchFormData({ ...schFormData, lastVerifiedAt: e.target.value })}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Eligibility Criteria (Comma-separated) *</label>
                <textarea
                  value={schFormData.eligibilityText}
                  onChange={(e) => setSchFormData({ ...schFormData, eligibilityText: e.target.value })}
                  rows={2}
                  placeholder="e.g. Full-time undergraduate in 200 Level, Minimum CGPA of 3.5/5.0"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                Records submitted without a recorded verification date (or by Editors without Verification Admin approval) are saved as <strong>Pending Verification</strong> and cannot display a verified badge.
              </p>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSchModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold shadow-sm"
                >
                  Save Opportunity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VERIFICATION PHOTO LIGHTBOX */}
      {previewImageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImageModal(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-bold text-slate-900">
                Submitted Verification / Supporting Circular Document
              </h4>
              <button
                onClick={() => setPreviewImageModal(null)}
                className="p-1 text-slate-500 hover:text-slate-800 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex items-center justify-center bg-slate-100 rounded-lg p-2">
              <img
                src={previewImageModal}
                alt="Submitted verification or circular document"
                className="max-w-full max-h-[70vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
