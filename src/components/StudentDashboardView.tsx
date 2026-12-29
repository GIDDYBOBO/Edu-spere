import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { LEARNING_COURSES, PRACTICE_QUIZZES, REWARD_CATALOG } from '../data/learningData';
import {
  CourseEnrollment,
  EduLedgerTransaction,
  QuizAttemptRecord,
  RewardCatalogItem,
} from '../types';
import {
  subscribeEduLedger,
  subscribeUserEnrollments,
  subscribeUserQuizAttempts,
  redeemRewardInFirestore,
} from '../services/eduRewardsService';
import { MeIdentitySection } from './MeIdentitySection';
import { MEDIA_ASSETS } from '../lib/media';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  FileText,
  CheckSquare,
  Gift,
  Award,
  Settings,
  Search,
  ChevronDown,
  User,
  Coins,
  LogOut,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  Bookmark,
  GraduationCap,
  PlayCircle,
  MessageSquarePlus,
  Upload,
  Trophy,
  Headphones,
  Loader2,
  X,
  LogIn,
  History,
  ArrowUpRight,
  ArrowDownRight,
  Snowflake,
} from 'lucide-react';

type DashboardPanel = 'overview' | 'watchlist' | 'certificates' | 'activity';

const LEDGER_LABELS: Record<EduLedgerTransaction['sourceType'], string> = {
  course_certificate: 'Completed Course',
  quiz_completion: 'Passed Quiz',
  resource_contribution: 'Uploaded Study Material',
  question_bounty_lock: 'Posted Q&A Bounty',
  question_bounty_payout: 'Solution Bounty Earned',
  resource_bounty_lock: 'Posted Material Request',
  resource_bounty_payout: 'Fulfilled Material Bounty',
  reward_redemption: 'Redeemed Reward',
};

function formatRelativeDate(iso: string): string {
  if (!iso) return 'Just now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return dt.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

export const StudentDashboardView: React.FC = () => {
  const {
    isAuthenticated,
    currentUser,
    setIsAuthModalOpen,
    setCurrentTab,
    logoutUser,
    eduWallet,
    userCertificates,
    publicInstitutions,
    watchlist,
    openInstitutionProfile,
    toggleWatchlist,
    setSearchQuery: setGlobalSearchQuery,
    openAcademySection,
    showToast,
  } = useApp();

  const [activePanel, setActivePanel] = useState<DashboardPanel>('overview');
  const [activityFilter, setActivityFilter] = useState<'all' | 'credits' | 'debits' | 'quizzes'>('all');
  const [dashboardSearch, setDashboardSearch] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);

  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);
  const [ledger, setLedger] = useState<EduLedgerTransaction[]>([]);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || currentUser.id === 'guest-visitor') {
      setEnrollments([]);
      setQuizAttempts([]);
      setLedger([]);
      return;
    }
    const unsubEnroll = subscribeUserEnrollments(currentUser.id, setEnrollments);
    const unsubQuiz = subscribeUserQuizAttempts(currentUser.id, setQuizAttempts);
    const unsubLedger = subscribeEduLedger(currentUser.id, setLedger);
    return () => {
      unsubEnroll();
      unsubQuiz();
      unsubLedger();
    };
  }, [isAuthenticated, currentUser.id]);

  const enrollmentByCourse = useMemo(() => {
    const map = new Map<string, CourseEnrollment>();
    enrollments.forEach((e) => map.set(e.courseId, e));
    return map;
  }, [enrollments]);

  const completedCoursesCount = useMemo(
    () => enrollments.filter((e) => e.completed).length,
    [enrollments]
  );

  const overallProgressPercent = useMemo(() => {
    if (LEARNING_COURSES.length === 0) return 0;
    let totalRatio = 0;
    for (const course of LEARNING_COURSES) {
      const enr = enrollmentByCourse.get(course.id);
      if (!enr) continue;
      if (enr.completed) {
        totalRatio += 1;
      } else if (course.lessons.length > 0) {
        totalRatio += Math.min(0.9, enr.completedLessonIds.length / course.lessons.length);
      }
    }
    return Math.round((totalRatio / LEARNING_COURSES.length) * 100);
  }, [enrollmentByCourse]);

  const quizAveragePercent = useMemo(() => {
    if (quizAttempts.length === 0) return null;
    const sum = quizAttempts.reduce((acc, q) => acc + (Number(q.scorePercent) || 0), 0);
    return Math.round(sum / quizAttempts.length);
  }, [quizAttempts]);

  const watchlistedInstitutions = useMemo(
    () => publicInstitutions.filter((inst) => watchlist.includes(inst.id)),
    [publicInstitutions, watchlist]
  );

  const searchResults = useMemo(() => {
    const q = dashboardSearch.trim().toLowerCase();
    if (!q) return null;
    const matchedCourses = LEARNING_COURSES.filter(
      (c) => c.title.toLowerCase().includes(q) || c.track.toLowerCase().includes(q)
    ).slice(0, 3);
    const matchedQuizzes = PRACTICE_QUIZZES.filter(
      (qz) => qz.title.toLowerCase().includes(q) || qz.subject.toLowerCase().includes(q)
    ).slice(0, 2);
    const matchedSchools = publicInstitutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          (i.acronym && i.acronym.toLowerCase().includes(q))
      )
      .slice(0, 3);
    return { matchedCourses, matchedQuizzes, matchedSchools };
  }, [dashboardSearch, publicInstitutions]);

  const resumeCourse = useMemo(() => {
    const inProgress = LEARNING_COURSES.find((c) => {
      const enr = enrollmentByCourse.get(c.id);
      return enr && !enr.completed && enr.completedLessonIds.length > 0;
    });
    if (inProgress) return inProgress;
    const nextUnstarted = LEARNING_COURSES.find((c) => !enrollmentByCourse.get(c.id)?.completed);
    return nextUnstarted || LEARNING_COURSES[0] || null;
  }, [enrollmentByCourse]);

  const resumeCoursePercent = useMemo(() => {
    if (!resumeCourse || resumeCourse.lessons.length === 0) return 0;
    const enr = enrollmentByCourse.get(resumeCourse.id);
    if (!enr) return 0;
    if (enr.completed) return 100;
    return Math.round((enr.completedLessonIds.length / resumeCourse.lessons.length) * 100);
  }, [resumeCourse, enrollmentByCourse]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = dashboardSearch.trim();
    if (!q) return;
    if (searchResults && searchResults.matchedSchools.length > 0 && searchResults.matchedCourses.length === 0) {
      setGlobalSearchQuery(q);
      setCurrentTab('schools');
      return;
    }
    if (searchResults && searchResults.matchedQuizzes.length > 0 && searchResults.matchedCourses.length === 0) {
      openAcademySection('quizzes');
      return;
    }
    if (searchResults && searchResults.matchedCourses.length > 0) {
      openAcademySection('courses', searchResults.matchedCourses[0].id);
      return;
    }
    setCurrentTab('resources');
  };

  const handleRedeem = async (reward: RewardCatalogItem) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setRedeemingId(reward.id);
    try {
      const rec = await redeemRewardInFirestore(reward, currentUser.id);
      showToast(`Redeemed "${reward.title}" · Pass Code: ${rec.redemptionCode}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not redeem reward right now.', 'warning');
    } finally {
      setRedeemingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="view-shell">
        <div className="app-container max-w-2xl mx-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto">
              <LayoutDashboard className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Sign In to Access Your Student Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              Track your enrolled courses, quiz scores, verified certificates, EDU token balance, and saved Nigerian institutions in one unified workspace.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm"
              >
                <LogIn className="w-4 h-4 text-teal-400" />
                <span>Sign In with Google</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentTab('home')}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const balance = eduWallet?.balance ?? 0;
  const totalEarned = eduWallet?.totalEarned ?? 0;
  const firstName = (currentUser.fullName || 'Student').trim().split(' ')[0];
  const userInitial = firstName.charAt(0).toUpperCase() || 'E';

  const sidebarItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
    badge?: string;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      active: activePanel === 'overview',
      onClick: () => setActivePanel('overview'),
    },
    {
      id: 'courses',
      label: 'My Courses',
      icon: BookOpen,
      active: false,
      onClick: () => openAcademySection('courses'),
    },
    {
      id: 'community',
      label: 'Community',
      icon: Users,
      active: false,
      onClick: () => setCurrentTab('community'),
    },
    {
      id: 'resources',
      label: 'Resources',
      icon: FileText,
      active: false,
      onClick: () => setCurrentTab('resources'),
    },
    {
      id: 'quizzes',
      label: 'Quizzes & Tests',
      icon: CheckSquare,
      active: false,
      onClick: () => openAcademySection('quizzes'),
    },
    {
      id: 'rewards',
      label: 'Rewards & Store',
      icon: Gift,
      active: false,
      onClick: () => setCurrentTab('rewards'),
    },
    {
      id: 'play',
      label: 'Play & Recharge',
      icon: Snowflake,
      active: false,
      onClick: () => setCurrentTab('play'),
    },
    {
      id: 'certificates',
      label: 'My Certificates',
      icon: Award,
      active: activePanel === 'certificates',
      onClick: () => setActivePanel('certificates'),
      badge: userCertificates.length > 0 ? String(userCertificates.length) : undefined,
    },
    {
      id: 'activity',
      label: 'My Activities',
      icon: History,
      active: activePanel === 'activity',
      onClick: () => setActivePanel('activity'),
      badge: ledger.length > 0 ? String(ledger.length) : undefined,
    },
    {
      id: 'watchlist',
      label: 'Saved Schools',
      icon: Bookmark,
      active: activePanel === 'watchlist',
      onClick: () => setActivePanel('watchlist'),
      badge: watchlistedInstitutions.length > 0 ? String(watchlistedInstitutions.length) : undefined,
    },
    {
      id: 'profile',
      label: 'Profile & Settings',
      icon: Settings,
      active: false,
      onClick: () => setCurrentTab('profile'),
    },
  ];

  return (
    <div className="view-shell">
      <div className="app-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT SIDEBAR (Matches EduSphere dark slate-900 + teal-600 identity) */}
          <aside className="lg:col-span-3 bg-slate-900 text-white rounded-2xl border border-slate-800 p-4 flex flex-col justify-between gap-6 lg:sticky lg:top-24">
            <div className="space-y-4">
              {/* Workspace Identity */}
              <div className="flex items-center gap-3 px-2 pb-3 border-b border-slate-800">
                <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">Student Workspace</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {currentUser.schoolName || 'EduSphere Nigeria'}
                  </div>
                </div>
              </div>

              {/* Navigation Links */}
              <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        item.active
                          ? 'bg-teal-600 text-white font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-slate-950/50 text-teal-300">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Bottom Promo Callout matching mockup */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 text-center space-y-2.5 hidden lg:block">
              <div className="w-9 h-9 rounded-lg bg-teal-950 border border-teal-800 text-amber-400 flex items-center justify-center mx-auto">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-white">Keep Learning!</h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Complete courses &amp; quizzes to earn EDU rewards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentTab('rewards')}
                className="w-full py-2 px-3 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Explore Rewards</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>

          {/* MAIN WORKSPACE CONTENT */}
          <div className="lg:col-span-9 space-y-6 min-w-0">
            {/* Top Workspace Search & Account Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0">
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={dashboardSearch}
                    onChange={(e) => setDashboardSearch(e.target.value)}
                    placeholder="Search courses, quizzes, schools, or study resources..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </form>

                {/* Live Instant Search Popover */}
                {searchResults && (
                  <div className="absolute left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl p-3 z-30 space-y-3 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Matching results</span>
                      <button
                        type="button"
                        onClick={() => setDashboardSearch('')}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        Clear
                      </button>
                    </div>
                    {searchResults.matchedCourses.length === 0 &&
                    searchResults.matchedQuizzes.length === 0 &&
                    searchResults.matchedSchools.length === 0 ? (
                      <div className="text-slate-500 py-1">
                        No direct match. Press Enter to search Academic Resources.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {searchResults.matchedCourses.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setDashboardSearch('');
                              openAcademySection('courses', c.id);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-slate-900 truncate">{c.title}</span>
                            <span className="text-[11px] text-teal-700 shrink-0">Course</span>
                          </button>
                        ))}
                        {searchResults.matchedQuizzes.map((qz) => (
                          <button
                            key={qz.id}
                            type="button"
                            onClick={() => {
                              setDashboardSearch('');
                              openAcademySection('quizzes');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-slate-900 truncate">{qz.title}</span>
                            <span className="text-[11px] text-teal-700 shrink-0">Quiz</span>
                          </button>
                        ))}
                        {searchResults.matchedSchools.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setDashboardSearch('');
                              openInstitutionProfile(s.id);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-slate-900 truncate">{s.name}</span>
                            <span className="text-[11px] text-slate-500 shrink-0">{s.state}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Account Dropdown Menu */}
              <div className="relative flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 transition-colors"
                >
                  <span className="w-6 h-6 rounded-md bg-teal-700 text-white flex items-center justify-center text-[11px] font-bold">
                    {userInitial}
                  </span>
                  <span className="max-w-[140px] truncate">{currentUser.fullName}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {userMenuOpen && (
                  <div
                    className="absolute right-0 top-full mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-xs"
                    onMouseLeave={() => setUserMenuOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setCurrentTab('profile');
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      <span>My Profile &amp; Privacy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setCurrentTab('rewards');
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Coins className="w-3.5 h-3.5 text-amber-600" />
                      <span>My EDU Wallet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setActivePanel('activity');
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <History className="w-3.5 h-3.5 text-slate-500" />
                      <span>My Activities</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setActivePanel('certificates');
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Award className="w-3.5 h-3.5 text-teal-700" />
                      <span>My Certificates</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setSupportModalOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                      <span>Help &amp; Support</span>
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={async () => {
                        setUserMenuOpen(false);
                        await logoutUser();
                        setCurrentTab('home');
                      }}
                      className="w-full px-3.5 py-2 text-left text-red-600 hover:bg-red-50 font-semibold flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {activePanel === 'overview' && (
              <>
                {/* Welcome Hero Banner (Matches HomeView dark slate + campus backdrop + teal accent) */}
                <section className="relative bg-slate-900 text-white rounded-2xl overflow-hidden border border-slate-800 p-6 sm:p-8">
                  <div className="absolute inset-0 z-0 opacity-25">
                    <img
                      src={MEDIA_ASSETS.heroCampus}
                      alt="Nigerian university campus"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900/90 to-slate-900/60" />
                  </div>

                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-teal-700 border-2 border-teal-400/50 text-white flex items-center justify-center text-xl sm:text-2xl font-bold shrink-0">
                        {userInitial}
                      </div>
                      <div className="space-y-1">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                          Welcome back, {firstName}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300">
                          Keep learning, contributing study materials, and earning EDU rewards on EduSphere.
                        </p>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-teal-300 pt-0.5">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                            <span>Verified {currentUser.academicStatus || 'Student'}</span>
                          </span>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <span className="text-slate-200">
                            {currentUser.schoolName || 'School affiliation not set'}
                          </span>
                          {currentUser.courseOfStudy && (
                            <>
                              <span className="text-slate-500" aria-hidden="true">·</span>
                              <span className="text-slate-300">{currentUser.courseOfStudy}</span>
                            </>
                          )}
                          {currentUser.studyLevelOrGradYear && (
                            <>
                              <span className="text-slate-500" aria-hidden="true">·</span>
                              <span className="text-slate-300">{currentUser.studyLevelOrGradYear}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
                      <div className="bg-slate-950/75 border border-slate-700/80 rounded-xl px-4 py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-[11px] text-slate-400">Your EDU Wallet</div>
                          <div className="text-base font-bold text-white font-mono tabular-nums">
                            {balance.toLocaleString()} EDU
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCurrentTab('rewards')}
                          className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                        >
                          Rewards Store
                        </button>
                      </div>
                      {!currentUser.schoolName && (
                        <button
                          type="button"
                          onClick={() => setCurrentTab('profile')}
                          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-teal-300 text-xs font-semibold rounded-lg whitespace-nowrap"
                        >
                          Complete School Profile →
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                {/* 4-Column KPI Strip (Truthful live database values + tabular-nums) */}
                <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium">Edu Token Balance</span>
                      <Coins className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {balance.toLocaleString()} EDU
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500">Available balance</span>
                      <button
                        type="button"
                        onClick={() => setCurrentTab('rewards')}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                      >
                        Redeem →
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium">Total Earned</span>
                      <Trophy className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {totalEarned.toLocaleString()} EDU
                    </div>
                    <div className="text-[11px] text-slate-500 pt-1">
                      <span className="font-mono tabular-nums">{ledger.length}</span> ledger entries
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium">Courses Completed</span>
                      <BookOpen className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {completedCoursesCount} / {LEARNING_COURSES.length}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">{userCertificates.length}</span> certificates
                      </span>
                      <button
                        type="button"
                        onClick={() => setCurrentTab('academy')}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                      >
                        View Progress →
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium">Quiz Score Average</span>
                      <Award className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                      {quizAveragePercent !== null ? `${quizAveragePercent}%` : '—'}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500">
                        {quizAttempts.length > 0
                          ? `Across ${quizAttempts.length} passed drill${quizAttempts.length === 1 ? '' : 's'}`
                          : 'No quizzes completed yet'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCurrentTab('academy')}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                      >
                        Practice →
                      </button>
                    </div>
                  </div>
                </section>

                {/* Middle Bento Row: Learning Progress + Quick Actions + Recent Activities */}
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                  {/* Card 1: Your Learning Progress */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900">Your Learning Progress</h2>
                        <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {overallProgressPercent}%
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs text-slate-500">Overall Course Completion</div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full transition-all"
                            style={{ width: `${overallProgressPercent}%` }}
                          />
                        </div>
                      </div>

                      {resumeCourse && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span className="font-semibold text-teal-800">
                              {resumeCoursePercent > 0 && resumeCoursePercent < 100
                                ? 'Continue Learning'
                                : 'Recommended Next Course'}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-slate-800">
                              {resumeCoursePercent}%
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 line-clamp-1">
                            {resumeCourse.title}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] text-slate-500">
                              +{resumeCourse.rewardEdu} EDU · {resumeCourse.lessons.length} Lessons
                            </span>
                            <button
                              type="button"
                              onClick={() => openAcademySection('courses', resumeCourse.id)}
                              className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
                            >
                              <span>{resumeCoursePercent > 0 ? 'Resume Course' : 'Start Course'}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="divide-y divide-slate-100 pt-1">
                        {LEARNING_COURSES.slice(0, 4).map((course) => {
                          const enr = enrollmentByCourse.get(course.id);
                          const status = enr?.completed
                            ? 'Completed'
                            : enr && enr.completedLessonIds.length > 0
                              ? 'In Progress'
                              : 'Not Started';

                          return (
                            <button
                              key={course.id}
                              type="button"
                              onClick={() => openAcademySection('courses', course.id)}
                              className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 rounded-md px-1 transition-colors"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    status === 'Completed'
                                      ? 'bg-emerald-600'
                                      : status === 'In Progress'
                                        ? 'bg-teal-600'
                                        : 'bg-slate-300'
                                  }`}
                                />
                                <span className="text-xs font-medium text-slate-800 truncate">
                                  {course.title}
                                </span>
                              </span>
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  status === 'Completed'
                                    ? 'text-emerald-700'
                                    : status === 'In Progress'
                                      ? 'text-teal-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {status}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openAcademySection('courses')}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 pt-2 border-t border-slate-100"
                    >
                      <span>View All Courses</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Card 2: Quick Actions */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>

                    <div className="grid grid-cols-2 gap-3 flex-1">
                      <button
                        type="button"
                        onClick={() => openAcademySection('courses', resumeCourse?.id || null)}
                        className="p-4 rounded-xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                      >
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-teal-700 flex items-center justify-center">
                          <PlayCircle className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">Continue Learning</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCurrentTab('community')}
                        className="p-4 rounded-xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                      >
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-teal-700 flex items-center justify-center">
                          <MessageSquarePlus className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">Ask a Question</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCurrentTab('resources')}
                        className="p-4 rounded-xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                      >
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-teal-700 flex items-center justify-center">
                          <Upload className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">Upload Resource</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openAcademySection('quizzes')}
                        className="p-4 rounded-xl bg-slate-50 hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                      >
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-teal-700 flex items-center justify-center">
                          <Trophy className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800">Take a Quiz</span>
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Your Recent Activities (Real Firestore Ledger) */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900">Your Recent Activities</h2>
                        <button
                          type="button"
                          onClick={() => setActivePanel('activity')}
                          className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                        >
                          View All →
                        </button>
                      </div>

                      {ledger.length === 0 ? (
                        <div className="py-6 text-center space-y-2">
                          <p className="text-xs text-slate-500 leading-relaxed">
                            No token or learning activities logged yet. Complete a course, pass a practice quiz, or share study materials to see live activity here.
                          </p>
                          <button
                            type="button"
                            onClick={() => openAcademySection('courses')}
                            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                          >
                            Start First Lesson
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {ledger.slice(0, 4).map((tx) => (
                            <div key={tx.id} className="py-2.5 flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                  {tx.description || LEDGER_LABELS[tx.sourceType]}
                                </div>
                                <div
                                  className={`text-[11px] font-mono tabular-nums font-semibold ${
                                    tx.direction === 'credit' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {tx.direction === 'credit' ? '+' : '-'}
                                  {tx.amount} EDU
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                                {formatRelativeDate(tx.createdAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* ME Pass & Digital Identity Integration (Meta Earth Testnet) */}
                <MeIdentitySection compact />

                {/* Bottom Row: Top Rewards + Join Our Community + Need Help */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  {/* Top Rewards */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900">Top Rewards</h2>
                      <button
                        type="button"
                        onClick={() => setCurrentTab('rewards')}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                      >
                        View Store →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                      {REWARD_CATALOG.slice(0, 3).map((item) => {
                        const canAfford = balance >= item.costEdu;
                        const isRedeeming = redeemingId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1">
                              <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                                {item.title}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums font-semibold text-teal-700">
                                {item.costEdu} EDU
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!canAfford || isRedeeming}
                              onClick={() => handleRedeem(item)}
                              className={`w-full py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                                canAfford
                                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {isRedeeming && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>{canAfford ? 'Redeem' : `Need ${item.costEdu}`}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Join Our Community */}
                  <div className="lg:col-span-4 relative bg-slate-900 text-white border border-slate-800 rounded-2xl overflow-hidden p-5 flex flex-col justify-between gap-4">
                    <div className="absolute inset-0 z-0 opacity-25">
                      <img
                        src={MEDIA_ASSETS.libraryStudents}
                        alt="Students collaborating"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/85 to-slate-900/60" />
                    </div>

                    <div className="relative z-10 space-y-1.5">
                      <h2 className="text-base font-bold text-white">Join Our Community</h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Connect with fellow students across schools and courses, ask questions, and earn EDU bounties.
                      </p>
                    </div>

                    <div className="relative z-10">
                      <button
                        type="button"
                        onClick={() => setCurrentTab('community')}
                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span>Go to Community</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Need Help? */}
                  <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 text-center">
                    <div className="space-y-2">
                      <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto">
                        <Headphones className="w-5 h-5" />
                      </div>
                      <h2 className="text-base font-bold text-slate-900">Need Help?</h2>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Get support with cut-offs, certificates, or institutional profiles.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSupportModalOpen(true)}
                      className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      Contact Support
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* WATCHLIST PANEL */}
            {activePanel === 'watchlist' && (
              <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Saved Schools &amp; Watchlist ({watchlistedInstitutions.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Quick access to your bookmarked Nigerian universities, polytechnics, and colleges.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('schools')}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                  >
                    Explore Directory
                  </button>
                </div>

                {watchlistedInstitutions.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      You have not saved any institutions yet. Browse the Nigerian institution directory and bookmark schools to compare cut-offs here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('schools')}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                    >
                      Browse Institutions
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {watchlistedInstitutions.map((inst) => (
                      <div
                        key={inst.id}
                        className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{inst.city}, {inst.state}</span>
                            <span className="font-mono tabular-nums text-teal-700 font-semibold">
                              Cut-Off: {inst.admissionInfo ? `${inst.admissionInfo.generalCutOffMark}+` : 'N/A'}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{inst.name}</h3>
                          <p className="text-xs text-slate-600 line-clamp-2">{inst.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => openInstitutionProfile(inst.id)}
                            className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
                          >
                            <span>View Profile</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWatchlist(inst.id)}
                            className="text-xs text-slate-500 hover:text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* CERTIFICATES PANEL */}
            {activePanel === 'certificates' && (
              <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      My Course Certificates (Preview · {userCertificates.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Provisional off-chain completion certificates earned from server-graded Learning Academy exams.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('academy')}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
                  >
                    Open Learning Academy
                  </button>
                </div>

                {userCertificates.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      You have not earned a certificate yet. Complete any course in the Learning Academy and score 70% or higher to earn a provisional demo certificate and EDU bonus.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('academy')}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                    >
                      Start a Course
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {userCertificates.map((cert) => (
                      <div
                        key={cert.id}
                        className="border border-slate-200 rounded-xl p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] text-teal-700 font-semibold">
                          <span>{cert.track}</span>
                          <span className="font-mono tabular-nums">{cert.scorePercent}% Score</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">{cert.courseTitle}</h3>
                        <div className="text-[11px] text-slate-500 font-mono">
                          Code: {cert.verificationCode}
                        </div>
                        <button
                          type="button"
                          onClick={() => openAcademySection('certificates')}
                          className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 pt-1"
                        >
                          <span>View &amp; Download in Academy</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ACTIVITY LEDGER PANEL */}
            {activePanel === 'activity' && (
              <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      My Academic &amp; EDU Token Activity ({ledger.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Complete real-time record of earned EDU tokens, quiz completions, resource uploads, and reward redemptions.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'credits', label: 'Earned (+EDU)' },
                      { id: 'debits', label: 'Spent' },
                      { id: 'quizzes', label: 'Quiz Passes' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActivityFilter(tab.id as typeof activityFilter)}
                        className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                          activityFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activityFilter === 'quizzes' ? (
                  quizAttempts.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <p className="text-xs text-slate-500">
                        You have not passed a practice quiz yet. Try a timed drill to earn EDU tokens.
                      </p>
                      <button
                        type="button"
                        onClick={() => openAcademySection('quizzes')}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                      >
                        Open Practice Quizzes
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {quizAttempts.map((q) => (
                        <div key={q.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{q.quizTitle}</div>
                            <div className="text-[11px] text-slate-500">
                              Score: <span className="font-mono tabular-nums font-semibold text-emerald-700">{q.scorePercent}%</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>{formatRelativeDate(q.completedAt)}</span>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                            +{q.rewardEduAwarded} EDU
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  (() => {
                    const filteredTx = ledger.filter((tx) => {
                      if (activityFilter === 'credits') return tx.direction === 'credit';
                      if (activityFilter === 'debits') return tx.direction === 'debit';
                      return true;
                    });
                    if (filteredTx.length === 0) {
                      return (
                        <div className="py-10 text-center space-y-3">
                          <p className="text-xs text-slate-500">
                            No matching token transactions in this category yet.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div className="divide-y divide-slate-100">
                        {filteredTx.map((tx) => {
                          const isCredit = tx.direction === 'credit';
                          return (
                            <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-start gap-2.5 min-w-0">
                                {isCredit ? (
                                  <ArrowUpRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                ) : (
                                  <ArrowDownRight className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0 space-y-0.5">
                                  <div className="font-semibold text-slate-900 truncate">
                                    {LEDGER_LABELS[tx.sourceType] || tx.sourceType}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">{tx.description}</div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div
                                  className={`font-mono tabular-nums font-bold ${
                                    isCredit ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {isCredit ? '+' : '-'}
                                  {tx.amount} EDU
                                </div>
                                <div className="text-[11px] text-slate-400">{formatRelativeDate(tx.createdAt)}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Support Modal */}
      {supportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">EduSphere Support &amp; Guidance</h3>
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                Need help picking a Nigerian university, checking JAMB subject combinations, or reporting outdated institutional records?
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                <div className="font-semibold text-slate-900">Editorial &amp; Student Support Desk</div>
                <div className="font-mono text-teal-700">registry@edusphere.ng</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSupportModalOpen(false);
                  setCurrentTab('career_guide');
                }}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg"
              >
                Open AI Career Guide
              </button>
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
