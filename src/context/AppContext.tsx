import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Institution,
  NewsArticle,
  Scholarship,
  Achievement,
  AuditLog,
  UserProfile,
  UserRole,
  RoleInvite,
  Review,
  DataReport,
  Course,
  CommunityTopic,
  VerificationStatus,
  VerificationRecord,
  EduWallet,
  CourseCertificate,
  AdminSession,
} from '../types';
import {
  subscribeEduWallet,
  subscribeUserCertificates,
  ensureEduWalletExists,
} from '../services/eduRewardsService';
import {
  INITIAL_INSTITUTIONS,
  INITIAL_NEWS,
  INITIAL_SCHOLARSHIPS,
  INITIAL_ACHIEVEMENTS,
  INITIAL_COMMUNITY_TOPICS,
} from '../data/initialData';
import { auth, db, googleProvider, isFirebaseConfigured, firebaseInitError, extractReadableFirestoreError } from '../lib/firebase';
import {
  syncGoogleUserProfile,
  listUsersFromFirestore,
  listRoleInvitesFromFirestore,
  createRoleInviteInFirestore,
  updateUserRoleInFirestore,
  updateUserWatchlistInFirestore,
  fetchPublishedInstitutionsFromFirestore,
  fetchAllInstitutionsForAdminFromFirestore,
  fetchVerificationHistoryForInstitution,
  fetchInstitutionBySlugOrIdFromFirestore,
  createInstitutionInFirestore,
  updateInstitutionInFirestore,
  submitForVerificationInFirestore,
  verifyInstitutionInFirestore,
  publishInstitutionInFirestore,
  unpublishInstitutionInFirestore,
  archiveInstitutionInFirestore,
  restoreInstitutionInFirestore,
  addCourseToInstitutionInFirestore,
  addReviewToInstitutionInFirestore,
  fetchAuditLogsFromFirestore,
  seedBaselineInstitutionsToFirestore,
  saveUserProfileAndPublicProjection,
  ensureBaselineInstitutionInFirestore,
} from '../services/firestoreInstitutionService';
import { getInstitutionCompleteness } from '../services/institutionService';
import { setIntelligenceAdminSessionToken } from '../services/intelligenceService';

export type NavigationTab =
  | 'home'
  | 'dashboard'
  | 'schools'
  | 'career_guide'
  | 'news'
  | 'admissions'
  | 'scholarships'
  | 'rankings'
  | 'students'
  | 'resources'
  | 'community'
  | 'academy'
  | 'rewards'
  | 'play'
  | 'registrar_portal'
  | 'profile'
  | 'admin';

interface ToastNotification {
  id: string;
  type: 'success' | 'info' | 'warning';
  message: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

interface AppContextType {
  currentTab: NavigationTab;
  previousTab: NavigationTab | null;
  setCurrentTab: (tab: NavigationTab) => void;
  selectedInstitutionId: string | null;
  setSelectedInstitutionId: (id: string | null) => void;
  openInstitutionProfile: (idOrSlug: string) => void;
  academyFocusTab: 'courses' | 'quizzes' | 'certificates';
  setAcademyFocusTab: (subTab: 'courses' | 'quizzes' | 'certificates') => void;
  academyFocusCourseId: string | null;
  setAcademyFocusCourseId: (courseId: string | null) => void;
  openAcademySection: (subTab: 'courses' | 'quizzes' | 'certificates', courseId?: string | null) => void;

  // Search & Global Filters
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filterLevel: string;
  setFilterLevel: (level: string) => void;
  filterState: string;
  setFilterState: (state: string) => void;
  resetFilters: () => void;

  // Database-Backed Data State
  institutions: Institution[];
  publicInstitutions: Institution[];
  isLoadingInstitutions: boolean;
  isSavingInstitution: boolean;
  dbError: string | null;
  refreshInstitutions: () => Promise<void>;
  fetchInstitutionBySlugOrId: (slugOrId: string) => Promise<Institution | null>;
  loadVerificationHistory: (institutionId: string) => Promise<VerificationRecord[]>;
  seedBaselineRegistry: () => Promise<ActionResult>;

  news: NewsArticle[];
  scholarships: Scholarship[];
  achievements: Achievement[];
  communityTopics: CommunityTopic[];
  auditLogs: AuditLog[];
  usersList: UserProfile[];
  roleInvites: RoleInvite[];
  dataReports: DataReport[];
  watchlist: string[];
  watchlistDrawerOpen: boolean;
  setWatchlistDrawerOpen: (open: boolean) => void;
  toggleWatchlist: (institutionId: string) => void;
  isInWatchlist: (institutionId: string) => boolean;

  // Admin & Registry Lifecycle Actions
  addInstitution: (inst: Omit<Institution, 'id' | 'slug' | 'lastUpdated' | 'publicationStatus'>) => Promise<ActionResult>;
  updateInstitution: (id: string, updates: Partial<Institution>, changesSummary?: string) => Promise<ActionResult>;
  submitForVerification: (id: string, sourceUsed?: string) => Promise<ActionResult>;
  verifyInstitution: (
    id: string,
    newStatus: VerificationStatus,
    sourceUsed?: string,
    notes?: string
  ) => Promise<ActionResult>;
  publishInstitution: (id: string) => Promise<ActionResult>;
  unpublishInstitution: (id: string) => Promise<ActionResult>;
  archiveInstitution: (id: string) => Promise<ActionResult>;
  restoreInstitution: (id: string) => Promise<ActionResult>;
  addCourseToInstitution: (
    institutionId: string,
    facultyName: string,
    departmentName: string,
    course: Omit<Course, 'id' | 'institutionId'>
  ) => Promise<ActionResult>;

  addNewsArticle: (newsItem: Omit<NewsArticle, 'id' | 'slug' | 'publishedAt'>) => void;
  deleteNewsArticle: (id: string) => void;
  addScholarship: (scholarship: Omit<Scholarship, 'id'>) => void;
  updateScholarship: (id: string, patch: Partial<Scholarship>) => void;
  deleteScholarship: (id: string) => void;
  addReview: (institutionId: string, review: Omit<Review, 'id' | 'date'>) => Promise<void>;
  addCommunityTopic: (topic: Omit<CommunityTopic, 'id' | 'repliesCount' | 'viewsCount' | 'lastActivity'>) => void;
  updateUserRole: (userId: string, newRole: UserRole, institutionId?: string) => Promise<ActionResult>;
  createRoleInvite: (email: string, role: UserRole, institutionId?: string) => Promise<ActionResult>;

  // Data Integrity & Inaccuracy Reporting
  submitDataReport: (report: Omit<DataReport, 'id' | 'timestamp' | 'status'>) => void;
  resolveDataReport: (reportId: string, status: DataReport['status'], notes?: string) => void;

  // Authentication & Session (Firebase Google Auth)
  currentUser: UserProfile;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  signInWithGoogle: () => Promise<boolean>;
  logoutUser: () => Promise<void>;
  adminSession: AdminSession | null;
  adminGateGoogleVerified: boolean;
  beginAdminGateSignIn: () => Promise<{ ok: boolean; error?: string; role?: UserRole; email?: string }>;
  completeAdminGateSession: (session: AdminSession) => void;
  lockAdminSession: (options?: { signOutFirebase?: boolean }) => Promise<void>;
  saveUserProfile: (updates: {
    fullName: string;
    academicStatus: UserProfile['academicStatus'];
    schoolName: string;
    institutionId?: string;
    courseOfStudy?: string;
    studyLevelOrGradYear?: string;
    stateOfOrigin?: string;
    bio?: string;
    phone?: string;
    publicFields: NonNullable<UserProfile['publicFields']>;
  }) => Promise<ActionResult>;

  // Phase 2: Edu Token Wallet & Certificates
  eduWallet: EduWallet | null;
  userCertificates: CourseCertificate[];

  // Database Connectivity Indicator
  isLiveDatabase: boolean;

  // Notification Toast
  toast: ToastNotification | null;
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
}

const GUEST_USER: UserProfile = {
  id: 'guest-visitor',
  fullName: 'Public Visitor',
  email: 'visitor@edusphere.ng',
  role: 'student',
  stateOfOrigin: 'FCT Abuja',
  savedInstitutionIds: [],
};

const INITIAL_REPORTS_DATA: DataReport[] = [
  {
    id: 'rep-01',
    institutionId: 'inst-ui',
    institutionName: 'University of Ibadan',
    category: 'Cut-Off Mark',
    details: 'The departmental cut-off for MBBS was adjusted in the latest Senate release.',
    suggestedCorrection: 'Check official UI Admissions circular dated 2026-02-01.',
    reportedByEmail: 'chidinma.eze@gmail.com',
    reportedByName: 'Chidinma Eze',
    timestamp: '2026-02-12 11:20:00',
    status: 'investigating',
  },
];

const CENTRAL_ADMIN_ROLES: UserRole[] = ['super_admin', 'verification_admin', 'editor'];

const TAB_TO_PATH: Record<Exclude<NavigationTab, 'admin'>, string> = {
  home: '/',
  dashboard: '/dashboard',
  schools: '/schools',
  career_guide: '/career-guide',
  admissions: '/admissions',
  scholarships: '/scholarships',
  news: '/news',
  rankings: '/rankings',
  students: '/students',
  resources: '/resources',
  community: '/community',
  academy: '/academy',
  rewards: '/rewards',
  play: '/play',
  registrar_portal: '/submit-update',
  profile: '/profile',
};

const PATH_TO_TAB: Record<string, Exclude<NavigationTab, 'admin'>> = Object.entries(
  TAB_TO_PATH
).reduce(
  (acc, [tab, path]) => {
    acc[path] = tab as Exclude<NavigationTab, 'admin'>;
    return acc;
  },
  {
    '/home': 'home',
    '/career_guide': 'career_guide',
    '/registrar': 'registrar_portal',
    '/registrar_portal': 'registrar_portal',
  } as Record<string, Exclude<NavigationTab, 'admin'>>
);

function buildPublicPath(tab: NavigationTab, instId: string | null): string {
  if (instId) {
    return `/school/${encodeURIComponent(instId)}`;
  }
  if (tab === 'admin') {
    return '/';
  }
  return TAB_TO_PATH[tab] || '/';
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const parseCurrentRoute = (): {
    tab: NavigationTab;
    instId: string | null;
    fromLegacyHash: boolean;
  } => {
    const hash = window.location.hash.replace(/^#\/?/, '').trim();

    // Secret master admin route: strictly /#prince or #/prince
    if (hash === 'prince' || hash.startsWith('prince?')) {
      return { tab: 'admin', instId: null, fromLegacyHash: false };
    }

    // Backwards-compatible handling if someone opens an older hash bookmark; immediately strip the hash
    if (hash) {
      if (hash.startsWith('school/')) {
        const slugOrId = decodeURIComponent(hash.slice('school/'.length));
        return { tab: 'schools', instId: slugOrId || null, fromLegacyHash: true };
      }
      const mapped = PATH_TO_TAB[`/${hash}`];
      if (mapped) {
        return { tab: mapped, instId: null, fromLegacyHash: true };
      }
      return { tab: 'home', instId: null, fromLegacyHash: true };
    }

    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    if (pathname.startsWith('/school/')) {
      const slugOrId = decodeURIComponent(pathname.slice('/school/'.length));
      return { tab: 'schools', instId: slugOrId || null, fromLegacyHash: false };
    }

    // Ignore '/admin' or '#/admin' so master admin route remains strictly private
    const matchedTab = PATH_TO_TAB[pathname];
    if (matchedTab) {
      return { tab: matchedTab, instId: null, fromLegacyHash: false };
    }

    return { tab: 'home', instId: null, fromLegacyHash: false };
  };

  const initialRoute = parseCurrentRoute();
  const [currentTab, setCurrentTabState] = useState<NavigationTab>(initialRoute.tab);
  const [previousTab, setPreviousTab] = useState<NavigationTab | null>(null);
  const [selectedInstitutionId, setSelectedInstitutionIdState] = useState<string | null>(initialRoute.instId);
  const [academyFocusTab, setAcademyFocusTab] = useState<'courses' | 'quizzes' | 'certificates'>('courses');
  const [academyFocusCourseId, setAcademyFocusCourseId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterLevel, setFilterLevel] = useState('all');
  const [filterState, setFilterState] = useState('all');

  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [isLoadingInstitutions, setIsLoadingInstitutions] = useState<boolean>(true);
  const [isSavingInstitution, setIsSavingInstitution] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [institutions, setInstitutions] = useState<Institution[]>(INITIAL_INSTITUTIONS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInvite[]>([]);

  const [news, setNews] = useState<NewsArticle[]>(INITIAL_NEWS);
  const [scholarships, setScholarships] = useState<Scholarship[]>(INITIAL_SCHOLARSHIPS);
  const [communityTopics, setCommunityTopics] = useState<CommunityTopic[]>(INITIAL_COMMUNITY_TOPICS);
  const [dataReports, setDataReports] = useState<DataReport[]>(INITIAL_REPORTS_DATA);

  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [watchlistDrawerOpen, setWatchlistDrawerOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserProfile>(GUEST_USER);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [eduWallet, setEduWallet] = useState<EduWallet | null>(null);
  const [userCertificates, setUserCertificates] = useState<CourseCertificate[]>([]);

  // Strict In-Memory Central Admin Gate State (NEVER stored in localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminGateGoogleVerified, setAdminGateGoogleVerified] = useState<boolean>(false);
  const currentTabRef = useRef<NavigationTab>(initialRoute.tab);
  const adminSessionRef = useRef<AdminSession | null>(null);
  const adminGateAuthFlowRef = useRef<boolean>(false);
  const adminGateGoogleVerifiedRef = useRef<boolean>(false);

  const clearAdminGateMemoryOnly = useCallback(() => {
    adminSessionRef.current = null;
    adminGateAuthFlowRef.current = false;
    adminGateGoogleVerifiedRef.current = false;
    setAdminSession(null);
    setAdminGateGoogleVerified(false);
    setIntelligenceAdminSessionToken(null);
    setUsersList([]);
    setRoleInvites([]);
    setAuditLogs([]);
  }, []);

  const resetToPublicGuestState = useCallback(() => {
    setCurrentUser(GUEST_USER);
    setIsAuthenticated(false);
    setWatchlist([]);
    setWatchlistDrawerOpen(false);
    setIsAuthModalOpen(false);
    clearAdminGateMemoryOnly();
  }, [clearAdminGateMemoryOnly]);

  const lockAdminSession = useCallback(
    async (options?: { signOutFirebase?: boolean }) => {
      clearAdminGateMemoryOnly();
      if (options?.signOutFirebase !== false) {
        try {
          if (auth?.currentUser) {
            await signOut(auth);
          }
        } catch {
          // ignore sign-out error
        }
        setCurrentUser(GUEST_USER);
        setIsAuthenticated(false);
        setWatchlist([]);
        setWatchlistDrawerOpen(false);
      }
    },
    [clearAdminGateMemoryOnly]
  );

  const handleTabIsolationTransition = useCallback(
    (prevTab: NavigationTab, nextTab: NavigationTab) => {
      currentTabRef.current = nextTab;

      // Entering /#prince from any public route: never inherit a public user login session!
      if (nextTab === 'admin' && prevTab !== 'admin') {
        clearAdminGateMemoryOnly();
        setCurrentUser(GUEST_USER);
        setIsAuthenticated(false);
        setWatchlist([]);
        setWatchlistDrawerOpen(false);
        setIsAuthModalOpen(false);
        if (auth?.currentUser) {
          void signOut(auth).catch(() => {});
        }
        return;
      }

      // Leaving /#prince back to public site: immediately lock admin session & clear staff credentials
      if (prevTab === 'admin' && nextTab !== 'admin') {
        clearAdminGateMemoryOnly();
        setCurrentUser(GUEST_USER);
        setIsAuthenticated(false);
        setWatchlist([]);
        if (auth?.currentUser) {
          void signOut(auth).catch(() => {});
        }
      }
    },
    [clearAdminGateMemoryOnly]
  );

  // Publicly visible institutions ONLY (published & not archived)
  const publicInstitutions = useMemo(
    () =>
      institutions.filter(
        (inst) => inst.publicationStatus === 'published' && !inst.isArchived
      ),
    [institutions]
  );

  // Subscribe to Firebase Auth State (isolated from /#prince unless explicitly authenticated via Admin Gate)
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      resetToPublicGuestState();
      setIsAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        resetToPublicGuestState();
        setIsAuthReady(true);
        return;
      }

      // CRITICAL ISOLATION: On the /#prince route, NEVER inherit a public site Firebase session.
      const hasValidSession =
        Boolean(adminSessionRef.current) &&
        adminSessionRef.current!.uid === fbUser.uid &&
        Date.now() < adminSessionRef.current!.expiresAt;
      const inExplicitAdminGateSignIn =
        adminGateAuthFlowRef.current || adminGateGoogleVerifiedRef.current;

      if (currentTabRef.current === 'admin' && !hasValidSession && !inExplicitAdminGateSignIn) {
        try {
          await signOut(auth);
        } catch {
          // ignore
        }
        resetToPublicGuestState();
        setIsAuthReady(true);
        return;
      }

      try {
        const synced = await syncGoogleUserProfile(fbUser);

        if (currentTabRef.current === 'admin' && !CENTRAL_ADMIN_ROLES.includes(synced.role)) {
          try {
            await signOut(auth);
          } catch {
            // ignore
          }
          resetToPublicGuestState();
          setIsAuthReady(true);
          return;
        }

        setCurrentUser(synced);
        setIsAuthenticated(true);
        setWatchlist(synced.savedInstitutionIds || []);
      } catch (err) {
        console.error('Auth profile sync error:', err);
        if (currentTabRef.current === 'admin') {
          try {
            await signOut(auth);
          } catch {
            // ignore
          }
          resetToPublicGuestState();
        } else {
          setCurrentUser({
            id: fbUser.uid,
            fullName: fbUser.displayName || fbUser.email || 'Authenticated User',
            email: fbUser.email || '',
            role: 'student',
            savedInstitutionIds: [],
          });
          setIsAuthenticated(true);
        }
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [resetToPublicGuestState]);

  // Subscribe to Phase 2 Edu Wallet & User Certificates when signed in on public member pages
  useEffect(() => {
    if (
      !isAuthReady ||
      !isAuthenticated ||
      currentTab === 'admin' ||
      !currentUser.id ||
      currentUser.id === 'guest-visitor'
    ) {
      setEduWallet(null);
      setUserCertificates([]);
      return;
    }

    ensureEduWalletExists(currentUser.id).catch(() => {});
    const unsubWallet = subscribeEduWallet(currentUser.id, (w) => setEduWallet(w));
    const unsubCerts = subscribeUserCertificates(currentUser.id, (certs) => setUserCertificates(certs));
    return () => {
      unsubWallet();
      unsubCerts();
    };
  }, [isAuthReady, isAuthenticated, currentTab, currentUser.id]);

  // Merge baseline Nigerian institutions with live Cloud Firestore records
  const refreshInstitutions = useCallback(async () => {
    if (!isAuthReady) return;
    if (!isFirebaseConfigured || !db) {
      setInstitutions(
        [...INITIAL_INSTITUTIONS].sort(
          (a, b) => (a.nationalRanking || 999) - (b.nationalRanking || 999)
        )
      );
      setDbError(firebaseInitError);
      setIsLoadingInstitutions(false);
      return;
    }
    setIsLoadingInstitutions(true);
    setDbError(null);
    try {
      const hasUnlockedAdmin =
        currentTab === 'admin' &&
        isAuthenticated &&
        Boolean(adminSession) &&
        adminSession!.uid === currentUser.id &&
        Date.now() < adminSession!.expiresAt &&
        CENTRAL_ADMIN_ROLES.includes(currentUser.role);

      const isScopedRegistrar =
        currentTab === 'registrar_portal' &&
        isAuthenticated &&
        currentUser.role === 'institution_admin';

      const rows =
        hasUnlockedAdmin || isScopedRegistrar
          ? await fetchAllInstitutionsForAdminFromFirestore()
          : await fetchPublishedInstitutionsFromFirestore();

      const mergedById = new Map<string, Institution>();
      const slugToId = new Map<string, string>();
      for (const baseInst of INITIAL_INSTITUTIONS) {
        mergedById.set(baseInst.id, baseInst);
        slugToId.set(baseInst.slug, baseInst.id);
      }

      for (const dbInst of rows) {
        const existingBaselineId = slugToId.get(dbInst.slug);
        if (existingBaselineId && existingBaselineId !== dbInst.id) {
          mergedById.delete(existingBaselineId);
        }
        mergedById.set(dbInst.id, dbInst);
        slugToId.set(dbInst.slug, dbInst.id);
      }

      const combined = Array.from(mergedById.values()).sort(
        (a, b) => (a.nationalRanking || 999) - (b.nationalRanking || 999)
      );
      setInstitutions(combined);

      if (
        hasUnlockedAdmin &&
        (currentUser.role === 'super_admin' || currentUser.role === 'verification_admin')
      ) {
        const logs = await fetchAuditLogsFromFirestore();
        setAuditLogs(logs);
      } else {
        setAuditLogs([]);
      }

      if (hasUnlockedAdmin && currentUser.role === 'super_admin') {
        const [uList, invList] = await Promise.all([
          listUsersFromFirestore(),
          listRoleInvitesFromFirestore(),
        ]);
        setUsersList(uList);
        setRoleInvites(invList);
      } else {
        setUsersList([]);
        setRoleInvites([]);
      }
    } catch (err) {
      setDbError(extractReadableFirestoreError(err));
    } finally {
      setIsLoadingInstitutions(false);
    }
  }, [isAuthReady, isAuthenticated, currentUser.role, currentUser.id, currentTab, adminSession]);

  useEffect(() => {
    refreshInstitutions();
  }, [refreshInstitutions]);

  useEffect(() => {
    if (initialRoute.fromLegacyHash) {
      const cleanPath = buildPublicPath(initialRoute.tab, initialRoute.instId);
      window.history.replaceState(null, '', cleanPath);
    }

    const handleRouteSync = () => {
      const route = parseCurrentRoute();
      const prevTab = currentTabRef.current;
      if (prevTab !== route.tab) {
        handleTabIsolationTransition(prevTab, route.tab);
      }
      setCurrentTabState(route.tab);
      setSelectedInstitutionIdState(route.instId);
      if (route.fromLegacyHash) {
        window.history.replaceState(null, '', buildPublicPath(route.tab, route.instId));
      }
    };

    window.addEventListener('popstate', handleRouteSync);
    window.addEventListener('hashchange', handleRouteSync);
    return () => {
      window.removeEventListener('popstate', handleRouteSync);
      window.removeEventListener('hashchange', handleRouteSync);
    };
  }, [handleTabIsolationTransition]);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  };

  const pushCleanPath = (path: string) => {
    const currentFull = `${window.location.pathname}${window.location.hash}`;
    if (currentFull !== path) {
      window.history.pushState(null, '', path);
    }
  };

  const setCurrentTab = (tab: NavigationTab) => {
    const prevTab = currentTabRef.current;
    if (prevTab !== tab) {
      if (prevTab !== 'admin') {
        setPreviousTab(prevTab);
      }
      handleTabIsolationTransition(prevTab, tab);
    }
    setSelectedInstitutionIdState(null);
    setCurrentTabState(tab);
    if (tab !== 'admin') {
      pushCleanPath(buildPublicPath(tab, null));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setSelectedInstitutionId = (id: string | null) => {
    if (id === null && selectedInstitutionId === null) {
      return;
    }
    if (id && currentTabRef.current === 'admin') {
      handleTabIsolationTransition('admin', 'schools');
      setCurrentTabState('schools');
    }
    setSelectedInstitutionIdState(id);
    if (id) {
      pushCleanPath(`/school/${encodeURIComponent(id)}`);
    } else if (currentTab !== 'admin') {
      pushCleanPath(buildPublicPath(currentTab, null));
    }
  };

  const openInstitutionProfile = (idOrSlug: string) => {
    if (currentTabRef.current === 'admin') {
      handleTabIsolationTransition('admin', 'schools');
      setCurrentTabState('schools');
    }
    const matched = institutions.find((i) => i.id === idOrSlug || i.slug === idOrSlug);
    const target = matched?.slug || idOrSlug;
    setSelectedInstitutionIdState(target);
    pushCleanPath(`/school/${encodeURIComponent(target)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAcademySection = (
    subTab: 'courses' | 'quizzes' | 'certificates' = 'courses',
    courseId: string | null = null
  ) => {
    setAcademyFocusTab(subTab);
    setAcademyFocusCourseId(courseId);
    setCurrentTab('academy');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterLevel('all');
    setFilterState('all');
  };

  const toggleWatchlist = (institutionId: string) => {
    if (!isAuthenticated) {
      showToast('Please sign in with Google to save institutions to your Watchlist.', 'info');
      setIsAuthModalOpen(true);
      return;
    }
    setWatchlist((prev) => {
      const exists = prev.includes(institutionId);
      const updated = exists ? prev.filter((id) => id !== institutionId) : [...prev, institutionId];
      if (currentUser.id) {
        updateUserWatchlistInFirestore(currentUser.id, updated).catch((err) => {
          console.warn('Could not persist watchlist to Firestore:', err);
        });
      }
      showToast(
        exists ? 'Removed institution from your Watchlist.' : 'Added institution to your Watchlist.',
        'info'
      );
      return updated;
    });
  };

  const isInWatchlist = (institutionId: string) => isAuthenticated && watchlist.includes(institutionId);

  const fetchInstitutionBySlugOrId = useCallback(
    async (slugOrId: string): Promise<Institution | null> => {
      const canReadAdminInst =
        currentTab === 'admin' &&
        isAuthenticated &&
        Boolean(adminSession) &&
        adminSession!.uid === currentUser.id &&
        Date.now() < adminSession!.expiresAt &&
        CENTRAL_ADMIN_ROLES.includes(currentUser.role);
      const fromDb = await fetchInstitutionBySlugOrIdFromFirestore(slugOrId, canReadAdminInst);
      if (fromDb) return fromDb;
      return INITIAL_INSTITUTIONS.find((i) => i.id === slugOrId || i.slug === slugOrId) || null;
    },
    [isAuthenticated, currentUser.role, currentUser.id, currentTab, adminSession]
  );

  const loadVerificationHistory = useCallback(async (institutionId: string): Promise<VerificationRecord[]> => {
    return fetchVerificationHistoryForInstitution(institutionId);
  }, []);

  const seedBaselineRegistry = async (): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can seed baseline registry records.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    setIsSavingInstitution(true);
    try {
      const count = await seedBaselineInstitutionsToFirestore(INITIAL_INSTITUTIONS, currentUser);
      await refreshInstitutions();
      showToast(
        count > 0
          ? `Imported ${count} baseline Nigerian institutions to Firestore.`
          : 'All baseline institutions are already present in Firestore.',
        'success'
      );
      return { ok: true };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  // ------------------------------------------------------------
  // INSTITUTION WORKFLOW MUTATIONS (FIRESTORE)
  // ------------------------------------------------------------

  const addInstitution = async (
    instData: Omit<Institution, 'id' | 'slug' | 'lastUpdated' | 'publicationStatus'>
  ): Promise<ActionResult> => {
    if (!isAuthenticated || !['super_admin', 'institution_admin'].includes(currentUser.role)) {
      const msg = 'Permission denied: Requires Super Admin or Institution Admin authentication.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    setIsSavingInstitution(true);
    try {
      const created = await createInstitutionInFirestore(instData, currentUser);
      await refreshInstitutions();
      showToast(
        `Saved "${created.name}" to Firestore (${created.verificationStatus.replace('_', ' ')} / Unpublished).`
      );
      return { ok: true, id: created.id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const updateInstitution = async (
    id: string,
    updates: Partial<Institution>,
    changesSummary?: string
  ): Promise<ActionResult> => {
    const target = institutions.find((i) => i.id === id);
    const canEdit =
      isAuthenticated &&
      (currentUser.role === 'super_admin' ||
        (currentUser.role === 'institution_admin' &&
          (currentUser.institutionId === id || target?.createdBy === currentUser.id)));

    if (!canEdit) {
      const msg = 'Permission denied: You are only authorized to edit your assigned or created institution.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    const safeUpdates: Partial<Institution> = { ...updates };
    delete safeUpdates.verificationStatus;
    delete safeUpdates.publicationStatus;
    delete safeUpdates.isArchived;
    delete safeUpdates.slug;

    setIsSavingInstitution(true);
    try {
      if (target && currentUser.role === 'super_admin') {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await updateInstitutionInFirestore(id, safeUpdates, currentUser, changesSummary);
      await refreshInstitutions();
      showToast('Institution changes committed to Firestore.');
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const submitForVerification = async (id: string, sourceUsed?: string): Promise<ActionResult> => {
    const target = institutions.find((i) => i.id === id);
    const canSubmit =
      isAuthenticated &&
      (currentUser.role === 'super_admin' ||
        (currentUser.role === 'institution_admin' &&
          (currentUser.institutionId === id || target?.createdBy === currentUser.id)));

    if (!canSubmit) {
      const msg = 'Permission denied: Cannot submit this institution for verification.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    setIsSavingInstitution(true);
    try {
      if (target && currentUser.role === 'super_admin') {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await submitForVerificationInFirestore(id, sourceUsed, currentUser);
      await refreshInstitutions();
      showToast('Submitted institution to Verification Administrators (Pending Verification).');
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const verifyInstitution = async (
    id: string,
    newStatus: VerificationStatus,
    sourceUsed?: string,
    notes?: string
  ): Promise<ActionResult> => {
    if (!isAuthenticated || !['super_admin', 'verification_admin'].includes(currentUser.role)) {
      const msg = 'Permission denied: Approval/Rejection requires Verification Admin or Super Admin clearance.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    const effectiveSource = sourceUsed?.trim() || 'Federal Ministry / NUC / NBTE / NCCE Official Registry';
    const target = institutions.find((i) => i.id === id);

    setIsSavingInstitution(true);
    try {
      if (target && currentUser.role === 'super_admin') {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await verifyInstitutionInFirestore(id, newStatus, effectiveSource, notes, currentUser);
      await refreshInstitutions();
      showToast(`Verification decision committed: ${newStatus.replace('_', ' ')}`);
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const publishInstitution = async (id: string): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Publication is restricted strictly to Super Administrators.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    const target = institutions.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Institution not found.' };
    if (target.isArchived || target.publicationStatus === 'archived') {
      const msg = 'Cannot publish an archived institution. Restore it from archive first.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    if (target.verificationStatus !== 'verified') {
      const msg = 'Cannot publish an unverified institution. Verify and approve the record first.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    if (!target.name?.trim() || !target.state?.trim() || !target.city?.trim() || !target.description?.trim()) {
      const msg = 'Cannot publish an incomplete record missing required core details.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    const completeness = getInstitutionCompleteness(target);

    setIsSavingInstitution(true);
    try {
      await ensureBaselineInstitutionInFirestore(target, currentUser);
      await publishInstitutionInFirestore(id, target.name, currentUser);
      await refreshInstitutions();
      showToast(`Published "${target.name}" (${completeness.score}/${completeness.total} checks) to public directory.`);
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const unpublishInstitution = async (id: string): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can unpublish institutions.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    const target = institutions.find((i) => i.id === id);

    setIsSavingInstitution(true);
    try {
      if (target) {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await unpublishInstitutionInFirestore(id, target?.name || id, currentUser);
      await refreshInstitutions();
      showToast(`Unpublished "${target?.name || id}" from public visibility.`, 'info');
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const archiveInstitution = async (id: string): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can archive institutions.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    const target = institutions.find((i) => i.id === id);

    setIsSavingInstitution(true);
    try {
      if (target) {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await archiveInstitutionInFirestore(id, target?.name || id, currentUser);
      await refreshInstitutions();
      showToast(`Archived "${target?.name || id}".`, 'warning');
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const restoreInstitution = async (id: string): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can restore archived institutions.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    const target = institutions.find((i) => i.id === id);

    setIsSavingInstitution(true);
    try {
      await restoreInstitutionInFirestore(id, target?.name || id, currentUser);
      await refreshInstitutions();
      showToast(`Restored "${target?.name || id}" as unpublished.`);
      return { ok: true, id };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const addCourseToInstitution = async (
    institutionId: string,
    facultyName: string,
    departmentName: string,
    courseData: Omit<Course, 'id' | 'institutionId'>
  ): Promise<ActionResult> => {
    const target = institutions.find((i) => i.id === institutionId);
    if (!target) return { ok: false, error: 'Institution not found.' };

    const canEdit =
      isAuthenticated &&
      (currentUser.role === 'super_admin' ||
        (currentUser.role === 'institution_admin' &&
          (currentUser.institutionId === institutionId || target.createdBy === currentUser.id)));

    if (!canEdit) {
      const msg = 'Permission denied: Cannot modify academic programs for this institution.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    setIsSavingInstitution(true);
    try {
      if (currentUser.role === 'super_admin') {
        await ensureBaselineInstitutionInFirestore(target, currentUser);
      }
      await addCourseToInstitutionInFirestore(target, facultyName, departmentName, courseData, currentUser);
      await refreshInstitutions();
      showToast(`Added programme "${courseData.name}" (${courseData.degreeType}) to Firestore.`);
      return { ok: true };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const addNewsArticle = (newsItem: Omit<NewsArticle, 'id' | 'slug' | 'publishedAt'>) => {
    if (!isAuthenticated || !['super_admin', 'institution_admin', 'editor'].includes(currentUser.role)) {
      showToast('Permission denied: Editorial or Administrative clearance required.', 'warning');
      return;
    }

    const slug = newsItem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newArticle: NewsArticle = {
      ...newsItem,
      id: `news-${Date.now()}`,
      slug,
      publishedAt: new Date().toISOString(),
    };
    setNews((prev) => [newArticle, ...prev]);
    showToast('News article added for current session.');
  };

  const deleteNewsArticle = (id: string) => {
    if (!isAuthenticated || !['super_admin', 'editor'].includes(currentUser.role)) {
      showToast('Permission denied: Only Super Admins or Editors can retract bulletins.', 'warning');
      return;
    }
    setNews((prev) => prev.filter((n) => n.id !== id));
    showToast('News bulletin removed.', 'warning');
  };

  const addScholarship = (schItem: Omit<Scholarship, 'id'>) => {
    if (!isAuthenticated || !['super_admin', 'verification_admin', 'editor'].includes(currentUser.role)) {
      showToast('Permission denied: Only authorised admins or editors can add scholarships.', 'warning');
      return;
    }
    const sourceUrl = (schItem.sourceUrl || '').trim();
    if (!/^https?:\/\//i.test(sourceUrl)) {
      showToast('An official https:// information source URL is required.', 'warning');
      return;
    }
    const canApproveVerified = ['super_admin', 'verification_admin'].includes(currentUser.role);
    const wantsVerified = Boolean(schItem.isVerified || schItem.verificationStatus === 'verified');
    const approved = wantsVerified && canApproveVerified && Boolean(schItem.lastVerifiedAt?.trim());

    const newSch: Scholarship = {
      ...schItem,
      id: `sch-${Date.now()}`,
      sourceUrl,
      isVerified: approved,
      verificationStatus: approved ? 'verified' : 'pending_review',
      approvedByEmail: approved ? currentUser.email : undefined,
      approvedAt: approved ? new Date().toISOString().split('T')[0] : undefined,
      lastUpdated: new Date().toISOString().split('T')[0],
    };
    setScholarships((prev) => [newSch, ...prev]);
    showToast(
      approved
        ? 'Verified scholarship opportunity published.'
        : 'Scholarship saved as pending verification.'
    );
  };

  const updateScholarship = (id: string, patch: Partial<Scholarship>) => {
    if (!isAuthenticated || !['super_admin', 'verification_admin'].includes(currentUser.role)) {
      showToast('Permission denied: Only Super Admins or Verification Admins can verify scholarships.', 'warning');
      return;
    }
    setScholarships((prev) =>
      prev.map((sch) => {
        if (sch.id !== id) return sch;
        const nextSource = (patch.sourceUrl ?? sch.sourceUrl ?? '').trim();
        const wantsVerified = Boolean(patch.isVerified ?? sch.isVerified);
        const nextVerifiedAt = (patch.lastVerifiedAt ?? sch.lastVerifiedAt ?? '').trim();
        const canVerify = wantsVerified && /^https?:\/\//i.test(nextSource) && Boolean(nextVerifiedAt);
        return {
          ...sch,
          ...patch,
          isVerified: canVerify,
          verificationStatus: patch.verificationStatus ?? (canVerify ? 'verified' : 'pending_review'),
          lastVerifiedAt: canVerify ? nextVerifiedAt : patch.lastVerifiedAt ?? sch.lastVerifiedAt,
          verifiedByEmail: canVerify ? currentUser.email : sch.verifiedByEmail,
          approvedByEmail: canVerify ? currentUser.email : sch.approvedByEmail,
          approvedAt: canVerify ? new Date().toISOString().split('T')[0] : sch.approvedAt,
          lastUpdated: new Date().toISOString().split('T')[0],
        };
      })
    );
    showToast('Scholarship verification status updated.');
  };

  const deleteScholarship = (id: string) => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      showToast('Permission denied: Only Super Administrators can remove scholarships.', 'warning');
      return;
    }
    setScholarships((prev) => prev.filter((s) => s.id !== id));
    showToast('Scholarship listing removed.', 'warning');
  };

  const addReview = async (institutionId: string, reviewData: Omit<Review, 'id' | 'date'>) => {
    if (!isAuthenticated) {
      showToast('Please sign in with Google to submit a verified review.', 'warning');
      setIsAuthModalOpen(true);
      return;
    }
    const target = institutions.find((i) => i.id === institutionId);
    if (!target) return;

    try {
      await addReviewToInstitutionInFirestore(target, reviewData, currentUser);
      await refreshInstitutions();
      showToast('Your verified institutional feedback has been saved to Firestore.');
    } catch (err) {
      showToast(extractReadableFirestoreError(err), 'warning');
    }
  };

  const addCommunityTopic = (topicData: Omit<CommunityTopic, 'id' | 'repliesCount' | 'viewsCount' | 'lastActivity'>) => {
    const newTopic: CommunityTopic = {
      ...topicData,
      id: `top-${Date.now()}`,
      repliesCount: 0,
      viewsCount: 1,
      lastActivity: 'Just now',
    };
    setCommunityTopics((prev) => [newTopic, ...prev]);
    showToast('Community topic posted.');
  };

  const updateUserRole = async (
    userId: string,
    newRole: UserRole,
    institutionId?: string
  ): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can modify user RBAC roles.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    setIsSavingInstitution(true);
    try {
      await updateUserRoleInFirestore(userId, newRole, currentUser, institutionId);
      await refreshInstitutions();
      showToast(`Updated user role in Firestore to ${newRole.replace('_', ' ').toUpperCase()}.`);
      return { ok: true };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const createRoleInvite = async (
    email: string,
    role: UserRole,
    institutionId?: string
  ): Promise<ActionResult> => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      const msg = 'Permission denied: Only Super Administrators can provision role invitations.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return { ok: false, error: 'Enter a valid Google account email address.' };
    }

    setIsSavingInstitution(true);
    try {
      await createRoleInviteInFirestore(email, role, institutionId, currentUser);
      await refreshInstitutions();
      showToast(`Provisioned ${role.replace('_', ' ')} invite for ${email.trim().toLowerCase()}.`);
      return { ok: true };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    } finally {
      setIsSavingInstitution(false);
    }
  };

  const submitDataReport = (repData: Omit<DataReport, 'id' | 'timestamp' | 'status'>) => {
    const newReport: DataReport = {
      ...repData,
      id: `rep-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      status: 'pending',
    };
    setDataReports((prev) => [newReport, ...prev]);
    showToast('Inaccuracy report logged for editorial review.', 'info');
  };

  const resolveDataReport = (reportId: string, status: DataReport['status'], notes?: string) => {
    if (!isAuthenticated || !['super_admin', 'editor'].includes(currentUser.role)) {
      showToast('Permission denied: Administrative review required to resolve reports.', 'warning');
      return;
    }

    setDataReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status, adminNotes: notes } : r)));
    showToast(`Report status updated to: ${status.toUpperCase()}`);
  };

  const saveUserProfile: AppContextType['saveUserProfile'] = async (updates) => {
    if (!isAuthenticated || !currentUser.id) {
      const msg = 'Please sign in with Google first to save your academic profile.';
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
    try {
      await saveUserProfileAndPublicProjection(currentUser.id, {
        ...updates,
        email: currentUser.email,
      });
      setCurrentUser((prev) => ({
        ...prev,
        fullName: updates.fullName.trim() || prev.fullName,
        academicStatus: updates.academicStatus,
        schoolName: updates.schoolName.trim(),
        courseOfStudy: updates.courseOfStudy,
        studyLevelOrGradYear: updates.studyLevelOrGradYear,
        stateOfOrigin: updates.stateOfOrigin,
        bio: updates.bio,
        phone: updates.phone,
        publicFields: updates.publicFields,
      }));
      showToast('Profile saved. Your school affiliation is now live publicly.');
      return { ok: true };
    } catch (err) {
      const msg = extractReadableFirestoreError(err);
      showToast(msg, 'warning');
      return { ok: false, error: msg };
    }
  };

  const signInWithGoogle = async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !auth) {
      showToast(
        firebaseInitError || 'Firebase sign-in is not configured in this deployment environment.',
        'warning'
      );
      return false;
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        const profile = await syncGoogleUserProfile(result.user);
        setCurrentUser(profile);
        setIsAuthenticated(true);
        setWatchlist(profile.savedInstitutionIds || []);
        showToast(`Signed in as ${profile.fullName}.`);
        return true;
      }
      return false;
    } catch (err: any) {
      const msg = err?.message || 'Google sign-in popup was cancelled or blocked.';
      showToast(msg, 'warning');
      return false;
    }
  };

  const beginAdminGateSignIn = async (): Promise<{
    ok: boolean;
    error?: string;
    role?: UserRole;
    email?: string;
  }> => {
    if (!isFirebaseConfigured || !auth) {
      return {
        ok: false,
        error: firebaseInitError || 'Firebase authentication is not configured.',
      };
    }

    adminGateAuthFlowRef.current = true;
    try {
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
      clearAdminGateMemoryOnly();

      const adminProvider = new GoogleAuthProvider();
      adminProvider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, adminProvider);

      if (!result.user) {
        adminGateAuthFlowRef.current = false;
        return { ok: false, error: 'Google sign-in did not return an account.' };
      }

      const profile = await syncGoogleUserProfile(result.user);
      if (!CENTRAL_ADMIN_ROLES.includes(profile.role)) {
        await signOut(auth).catch(() => {});
        resetToPublicGuestState();
        return {
          ok: false,
          error:
            'Access Denied: This Google account does not hold central administrative privileges.',
        };
      }

      adminGateGoogleVerifiedRef.current = true;
      adminGateAuthFlowRef.current = false;
      setAdminGateGoogleVerified(true);
      setCurrentUser(profile);
      setIsAuthenticated(true);
      setWatchlist(profile.savedInstitutionIds || []);
      return { ok: true, role: profile.role, email: profile.email };
    } catch (err: any) {
      adminGateAuthFlowRef.current = false;
      adminGateGoogleVerifiedRef.current = false;
      setAdminGateGoogleVerified(false);
      return {
        ok: false,
        error: err?.message || 'Administrator Google sign-in was cancelled or blocked.',
      };
    }
  };

  const completeAdminGateSession = useCallback((session: AdminSession) => {
    adminSessionRef.current = session;
    adminGateGoogleVerifiedRef.current = true;
    adminGateAuthFlowRef.current = false;
    setAdminSession(session);
    setAdminGateGoogleVerified(true);
    setIntelligenceAdminSessionToken(session.token);
  }, []);

  const logoutUser = async () => {
    await lockAdminSession({ signOutFirebase: true });
    showToast('Signed out cleanly.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        currentTab,
        previousTab,
        setCurrentTab,
        selectedInstitutionId,
        setSelectedInstitutionId,
        openInstitutionProfile,
        academyFocusTab,
        setAcademyFocusTab,
        academyFocusCourseId,
        setAcademyFocusCourseId,
        openAcademySection,
        searchQuery,
        setSearchQuery,
        filterLevel,
        setFilterLevel,
        filterState,
        setFilterState,
        resetFilters,
        institutions,
        publicInstitutions,
        isLoadingInstitutions,
        isSavingInstitution,
        dbError,
        refreshInstitutions,
        fetchInstitutionBySlugOrId,
        loadVerificationHistory,
        seedBaselineRegistry,
        news,
        scholarships,
        achievements: INITIAL_ACHIEVEMENTS,
        communityTopics,
        auditLogs,
        usersList,
        roleInvites,
        dataReports,
        watchlist,
        watchlistDrawerOpen,
        setWatchlistDrawerOpen,
        toggleWatchlist,
        isInWatchlist,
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
        addReview,
        addCommunityTopic,
        updateUserRole,
        createRoleInvite,
        submitDataReport,
        resolveDataReport,
        currentUser,
        isAuthenticated,
        isAuthReady,
        isAuthModalOpen,
        setIsAuthModalOpen,
        signInWithGoogle,
        logoutUser,
        adminSession,
        adminGateGoogleVerified,
        beginAdminGateSignIn,
        completeAdminGateSession,
        lockAdminSession,
        saveUserProfile,
        eduWallet,
        userCertificates,
        isLiveDatabase: Boolean(isFirebaseConfigured && db),
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
