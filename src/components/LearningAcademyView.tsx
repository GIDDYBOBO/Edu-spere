import React, { useEffect, useMemo, useState } from 'react';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../data/learningData';
import {
  CourseCertificate,
  CourseEnrollment,
  LearningCourse,
  PracticeQuiz,
  QuizAttemptRecord,
} from '../types';
import { useApp } from '../context/AppContext';
import {
  subscribeUserEnrollments,
  subscribeUserQuizAttempts,
  markCourseLessonCompleteInFirestore,
  submitServerGradedAssessment,
  completeCourseAndIssueCertificate,
  completePracticeQuizInFirestore,
  lookupCertificateByCode,
} from '../services/eduRewardsService';
import {
  GraduationCap,
  Award,
  CheckCircle2,
  BookOpen,
  Coins,
  Clock,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Search,
  Download,
  X,
  HelpCircle,
  Loader2,
  Sparkles,
  Share2,
} from 'lucide-react';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadCertificateHtml(cert: CourseCertificate) {
  const safeName = escapeHtml(cert.recipientName);
  const safeSchool = cert.schoolName ? escapeHtml(cert.schoolName) : '';
  const safeCourse = escapeHtml(cert.courseTitle);
  const safeTrack = escapeHtml(cert.track);
  const safeCode = escapeHtml(cert.verificationCode);
  const safeIssuer = escapeHtml(cert.issuedBy);
  const dateStr = escapeHtml(cert.issuedAt ? cert.issuedAt.split('T')[0] : new Date().toISOString().split('T')[0]);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>EduSphere Nigeria Certificate - ${safeCode}</title>
<style>
  body { font-family: Georgia, serif; background: #f8fafc; color: #0f172a; padding: 40px; }
  .card { max-width: 820px; margin: 0 auto; background: #ffffff; border: 8px double #0f766e; padding: 48px; box-shadow: 0 20px 50px rgba(15,23,42,0.08); }
  .eyebrow { font-family: system-ui, sans-serif; font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; color: #0f766e; font-weight: 700; }
  h1 { font-size: 34px; margin: 12px 0 8px; }
  .name { font-size: 30px; color: #0f766e; margin: 20px 0 6px; font-weight: bold; }
  .course { font-size: 22px; font-weight: bold; margin: 14px 0; }
  .meta { font-family: system-ui, sans-serif; font-size: 13px; color: #475569; margin-top: 28px; display: flex; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 16px; }
</style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">EduSphere Nigeria · Provisional Off-Chain Demo Certificate</div>
    <h1>Certificate of Completion (Preview)</h1>
    <p>This certifies that</p>
    <div class="name">${safeName}</div>
    ${safeSchool ? `<p style="font-family: system-ui, sans-serif; font-size: 14px; color: #334155;">${safeSchool}</p>` : ''}
    <p>has successfully completed all required modules and passed the final mastery assessment for</p>
    <div class="course">${safeCourse}</div>
    <p style="font-family: system-ui, sans-serif; font-size: 14px;">Track: <strong>${safeTrack}</strong> · Assessment Score: <strong>${cert.scorePercent}%</strong></p>
    <div class="meta">
      <div>Issued By: <strong>${safeIssuer}</strong><br/>Date: ${dateStr}</div>
      <div style="text-align:right;">Verification Code:<br/><strong>${safeCode}</strong></div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `edusphere-certificate-${cert.verificationCode}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LearningAcademyView: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    setIsAuthModalOpen,
    userCertificates,
    eduWallet,
    showToast,
    setCurrentTab,
    academyFocusTab,
    setAcademyFocusTab,
    academyFocusCourseId,
    setAcademyFocusCourseId,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'courses' | 'quizzes' | 'certificates'>(academyFocusTab || 'courses');
  const [trackFilter, setTrackFilter] = useState<string>('all');
  const [courseSearch, setCourseSearch] = useState<string>('');
  const [quizFilterMode, setQuizFilterMode] = useState<'all' | 'passed'>('all');
  const [quizSearch, setQuizSearch] = useState<string>('');

  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);

  // Active Course Player
  const [activeCourse, setActiveCourse] = useState<LearningCourse | null>(null);
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);
  const [inCourseQuiz, setInCourseQuiz] = useState(false);
  const [courseAnswers, setCourseAnswers] = useState<Record<string, number>>({});
  const [courseQuizResult, setCourseQuizResult] = useState<{
    scorePercent: number;
    passed: boolean;
    eduAwarded: number;
    certificate?: CourseCertificate;
    questionResults?: Record<string, boolean>;
    attestationId?: string | null;
    persistenceMode?: 'firestore_atomic' | 'in_memory_session_only';
    persistenceStatus?: 'provisional_saved' | 'not_needed' | 'failed';
    persistenceError?: string;
  } | null>(null);
  const [submittingCourse, setSubmittingCourse] = useState(false);

  // Active Practice Quiz Runner
  const [activeQuiz, setActiveQuiz] = useState<PracticeQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{
    scorePercent: number;
    passed: boolean;
    eduAwarded: number;
    alreadyClaimed: boolean;
    questionResults?: Record<string, boolean>;
    attestationId?: string | null;
    persistenceMode?: 'firestore_atomic' | 'in_memory_session_only';
    persistenceStatus?: 'provisional_saved' | 'not_needed' | 'failed';
    persistenceError?: string;
  } | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Certificate Modal & Lookup
  const [selectedCert, setSelectedCert] = useState<CourseCertificate | null>(null);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<CourseCertificate | null | 'not_found'>(null);

  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || currentUser.id === 'guest-visitor') {
      setEnrollments([]);
      setQuizAttempts([]);
      return;
    }
    const unsubE = subscribeUserEnrollments(currentUser.id, setEnrollments);
    const unsubQ = subscribeUserQuizAttempts(currentUser.id, setQuizAttempts);
    return () => {
      unsubE();
      unsubQ();
    };
  }, [isAuthenticated, currentUser.id]);

  useEffect(() => {
    if (academyFocusTab) {
      setActiveSubTab(academyFocusTab);
    }
    if (academyFocusCourseId) {
      const targetCourse = LEARNING_COURSES.find((c) => c.id === academyFocusCourseId);
      if (targetCourse) {
        setActiveCourse(targetCourse);
        setActiveLessonIndex(0);
        setInCourseQuiz(false);
        setCourseAnswers({});
        setCourseQuizResult(null);
      }
      setAcademyFocusCourseId(null);
    }
  }, [academyFocusTab, academyFocusCourseId, setAcademyFocusCourseId]);

  const enrollmentByCourse = useMemo(() => {
    const map: Record<string, CourseEnrollment> = {};
    enrollments.forEach((e) => {
      map[e.courseId] = e;
    });
    return map;
  }, [enrollments]);

  const certByCourse = useMemo(() => {
    const map: Record<string, CourseCertificate> = {};
    userCertificates.forEach((c) => {
      map[c.courseId] = c;
    });
    return map;
  }, [userCertificates]);

  const passedQuizById = useMemo(() => {
    const map: Record<string, QuizAttemptRecord> = {};
    quizAttempts.forEach((q) => {
      map[q.quizId] = q;
    });
    return map;
  }, [quizAttempts]);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return LEARNING_COURSES.filter((c) => {
      if (trackFilter !== 'all' && c.track !== trackFilter) return false;
      if (q) {
        return (
          c.title.toLowerCase().includes(q) ||
          c.track.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [trackFilter, courseSearch]);

  const filteredQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase();
    return PRACTICE_QUIZZES.filter((quiz) => {
      if (quizFilterMode === 'passed' && !passedQuizById[quiz.id]) return false;
      if (q) {
        return (
          quiz.title.toLowerCase().includes(q) ||
          quiz.subject.toLowerCase().includes(q) ||
          quiz.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [quizFilterMode, quizSearch, passedQuizById]);

  const openCourse = (course: LearningCourse) => {
    setActiveCourse(course);
    setActiveLessonIndex(0);
    setInCourseQuiz(false);
    setCourseAnswers({});
    setCourseQuizResult(null);
  };

  const handleCompleteLesson = async (course: LearningCourse, lessonId: string, nextIdx: number) => {
    if (isAuthenticated) {
      try {
        await markCourseLessonCompleteInFirestore(course, lessonId, currentUser.id);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to sync lesson progress to Cloud Firestore.';
        showToast(`Lesson advanced locally, but cloud sync failed (${msg}).`, 'warning');
      }
    }
    if (nextIdx < course.lessons.length) {
      setActiveLessonIndex(nextIdx);
    } else {
      setInCourseQuiz(true);
    }
  };

  const handleSubmitCourseQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }

    setSubmittingCourse(true);
    try {
      const completedLessonIds = enrollmentByCourse[activeCourse.id]?.completedLessonIds || [];
      const serverGrade = await submitServerGradedAssessment({
        assessmentType: 'course_assessment',
        activityId: activeCourse.id,
        answers: courseAnswers,
        completedLessonIds,
      });

      try {
        const res = await completeCourseAndIssueCertificate(
          activeCourse,
          serverGrade,
          currentUser
        );
        setCourseQuizResult({
          scorePercent: serverGrade.scorePercent,
          passed: res.passed,
          eduAwarded: res.eduAwarded,
          certificate: res.certificate,
          questionResults: serverGrade.questionResults,
          attestationId: serverGrade.attestation?.attestationId || null,
          persistenceMode: serverGrade.persistenceMode,
          persistenceStatus: res.passed ? 'provisional_saved' : 'not_needed',
        });
        if (res.passed && res.eduAwarded > 0) {
          showToast(
            `Passed (${serverGrade.scorePercent}%)! Server-graded session attestation verified; provisional demo certificate & +${res.eduAwarded} EDU saved.`,
            'success'
          );
        } else if (res.passed) {
          showToast(
            `Score ${serverGrade.scorePercent}% — Provisional demo certificate already recorded on your profile.`,
            'info'
          );
        } else {
          showToast(
            `Scored ${serverGrade.scorePercent}%. You need ${activeCourse.passScorePercent}% to pass.`,
            'warning'
          );
        }
      } catch (persistErr: unknown) {
        const errMsg =
          persistErr instanceof Error
            ? persistErr.message
            : 'Unable to save provisional completion record to Firestore.';
        // Never discard the student's server-graded score or attestation on persistence failure
        setCourseQuizResult({
          scorePercent: serverGrade.scorePercent,
          passed: serverGrade.passed,
          eduAwarded: 0,
          questionResults: serverGrade.questionResults,
          attestationId: serverGrade.attestation?.attestationId || null,
          persistenceMode: serverGrade.persistenceMode,
          persistenceStatus: 'failed',
          persistenceError: errMsg,
        });
        showToast(
          `Server graded (${serverGrade.scorePercent}%), but provisional Firestore save failed: ${errMsg}`,
          'warning'
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to grade assessment on server.', 'warning');
    } finally {
      setSubmittingCourse(false);
    }
  };

  const handleSubmitPracticeQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }

    setSubmittingQuiz(true);
    try {
      const serverGrade = await submitServerGradedAssessment({
        assessmentType: 'practice_quiz',
        activityId: activeQuiz.id,
        answers: quizAnswers,
      });

      try {
        const res = await completePracticeQuizInFirestore(
          activeQuiz,
          serverGrade,
          currentUser
        );
        setQuizResult({
          scorePercent: serverGrade.scorePercent,
          passed: res.passed,
          eduAwarded: res.eduAwarded,
          alreadyClaimed: res.alreadyClaimed,
          questionResults: serverGrade.questionResults,
          attestationId: serverGrade.attestation?.attestationId || null,
          persistenceMode: serverGrade.persistenceMode,
          persistenceStatus: res.passed ? 'provisional_saved' : 'not_needed',
        });
        if (res.passed && res.eduAwarded > 0) {
          showToast(
            `Quiz passed (${serverGrade.scorePercent}%)! Server-graded session attestation verified & +${res.eduAwarded} provisional EDU recorded.`,
            'success'
          );
        } else if (res.passed && res.alreadyClaimed) {
          showToast(
            `Scored ${serverGrade.scorePercent}%! First-pass provisional EDU reward was previously claimed.`,
            'info'
          );
        } else {
          showToast(
            `Scored ${serverGrade.scorePercent}%. Score ${activeQuiz.passScorePercent}%+ to earn +${activeQuiz.rewardEdu} provisional EDU.`,
            'warning'
          );
        }
      } catch (persistErr: unknown) {
        const errMsg =
          persistErr instanceof Error
            ? persistErr.message
            : 'Unable to save provisional quiz record to Firestore.';
        // Preserve server-graded result instead of discarding it
        setQuizResult({
          scorePercent: serverGrade.scorePercent,
          passed: serverGrade.passed,
          eduAwarded: 0,
          alreadyClaimed: false,
          questionResults: serverGrade.questionResults,
          attestationId: serverGrade.attestation?.attestationId || null,
          persistenceMode: serverGrade.persistenceMode,
          persistenceStatus: 'failed',
          persistenceError: errMsg,
        });
        showToast(
          `Server graded (${serverGrade.scorePercent}%), but provisional Firestore save failed: ${errMsg}`,
          'warning'
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to grade quiz on server.', 'warning');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleVerifyLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupCode.trim()) return;
    setLookupLoading(true);
    setLookupResult(null);
    try {
      const found = await lookupCertificateByCode(lookupCode);
      setLookupResult(found || 'not_found');
    } catch {
      setLookupResult('not_found');
    } finally {
      setLookupLoading(false);
    }
  };

  // Course Detail Player View
  if (activeCourse) {
    const enrollment = enrollmentByCourse[activeCourse.id];
    const completedSet = new Set(enrollment?.completedLessonIds || []);
    const earnedCert = certByCourse[activeCourse.id];
    const lesson = activeCourse.lessons[activeLessonIndex];

    return (
      <div className="view-shell">
        <div className="app-container view-stack">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => setActiveCourse(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-teal-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Learning Academy</span>
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-semibold inline-flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" />
                <span>+{activeCourse.rewardEdu} EDU on Completion</span>
              </span>
              {earnedCert && (
                <button
                  onClick={() => setSelectedCert(earnedCert)}
                  className="px-3 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold inline-flex items-center gap-1"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>View Certificate</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Sidebar Syllabus */}
            <aside className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                  {activeCourse.track}
                </span>
                <h2 className="text-sm font-bold text-slate-900 mt-0.5">{activeCourse.title}</h2>
                <p className="text-[11px] text-slate-500 mt-1">{activeCourse.instructorOrBody}</p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                {activeCourse.lessons.map((les, idx) => {
                  const done = completedSet.has(les.id);
                  const active = !inCourseQuiz && activeLessonIndex === idx;
                  return (
                    <button
                      key={les.id}
                      onClick={() => {
                        setInCourseQuiz(false);
                        setActiveLessonIndex(idx);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border flex items-start gap-2 transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          done ? 'text-emerald-500' : active ? 'text-teal-400' : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="font-semibold leading-snug">
                          {idx + 1}. {les.title}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                          {les.durationMinutes} mins
                        </div>
                      </div>
                    </button>
                  );
                })}

                <button
                  onClick={() => setInCourseQuiz(true)}
                  className={`w-full text-left p-2.5 rounded-lg border flex items-center gap-2 transition-colors ${
                    inCourseQuiz
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100'
                  }`}
                >
                  <Award className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="font-bold">Final Assessment &amp; Certificate</div>
                    <div className={`text-[10px] ${inCourseQuiz ? 'text-teal-100' : 'text-teal-700'}`}>
                      Pass ≥ {activeCourse.passScorePercent}% · Earn +{activeCourse.rewardEdu} EDU
                    </div>
                  </div>
                </button>
              </div>
            </aside>

            {/* Main Lesson / Assessment Panel */}
            <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
              {!inCourseQuiz && lesson ? (
                <>
                  <div className="border-b border-slate-100 pb-4 space-y-1">
                    <div className="text-xs font-semibold text-teal-700">
                      Lesson {activeLessonIndex + 1} of {activeCourse.lessons.length} · {lesson.durationMinutes} min read
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{lesson.title}</h1>
                    <p className="text-xs sm:text-sm text-slate-600">{lesson.summary}</p>
                  </div>

                  <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
                    {lesson.contentParagraphs.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Key Takeaways
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {lesson.keyTakeaways.map((kt, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                          <span>{kt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <button
                      disabled={activeLessonIndex === 0}
                      onClick={() => setActiveLessonIndex((i) => Math.max(0, i - 1))}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-40"
                    >
                      Previous Lesson
                    </button>
                    <button
                      onClick={() => handleCompleteLesson(activeCourse, lesson.id, activeLessonIndex + 1)}
                      className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>
                        {activeLessonIndex + 1 < activeCourse.lessons.length
                          ? 'Complete & Next Lesson'
                          : 'Complete & Take Final Assessment'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSubmitCourseQuiz} className="space-y-6">
                  <div className="border-b border-slate-100 pb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-teal-700 uppercase">
                        Course Certification Exam
                      </span>
                      <h2 className="text-xl font-bold text-slate-900">
                        {activeCourse.title} Assessment
                      </h2>
                      <p className="text-xs text-slate-500">
                        Score {activeCourse.passScorePercent}% or higher to earn your verifiable certificate and +{activeCourse.rewardEdu} EDU.
                      </p>
                    </div>
                  </div>

                  {!isAuthenticated && (
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-3">
                      <span>Sign in with Google so your certificate and EDU tokens can be saved to your account.</span>
                      <button
                        type="button"
                        onClick={() => setIsAuthModalOpen(true)}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold shrink-0"
                      >
                        Sign In
                      </button>
                    </div>
                  )}

                  <div className="space-y-5">
                    {activeCourse.quiz.map((q, idx) => {
                      const picked = courseAnswers[q.id];
                      const showFeedback = courseQuizResult !== null;
                      return (
                        <div key={q.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
                          <div className="font-bold text-slate-900 text-sm">
                            {idx + 1}. {q.prompt}
                          </div>
                          <div className="space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const isSelected = picked === optIdx;
                              const isCorrect = optIdx === q.correctIndex;
                              let cls = 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100';
                              if (showFeedback) {
                                if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold';
                                else if (isSelected) cls = 'bg-red-50 border-red-300 text-red-900';
                              } else if (isSelected) {
                                cls = 'bg-teal-50 border-teal-600 text-teal-900 font-semibold';
                              }
                              return (
                                <label
                                  key={optIdx}
                                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${cls}`}
                                >
                                  <input
                                    type="radio"
                                    name={`cq-${q.id}`}
                                    disabled={showFeedback}
                                    checked={isSelected}
                                    onChange={() =>
                                      setCourseAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                    }
                                  />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                          {showFeedback && (
                            <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded p-2">
                              {typeof courseQuizResult?.questionResults?.[q.id] === 'boolean' && (
                                <span
                                  className={`font-semibold mr-1.5 ${
                                    courseQuizResult.questionResults[q.id]
                                      ? 'text-emerald-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  [{courseQuizResult.questionResults[q.id] ? 'Server Verified: Correct' : 'Server Verified: Incorrect'}]
                                </span>
                              )}
                              <strong>Explanation:</strong> {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {courseQuizResult && (
                    <div
                      className={`p-4 rounded-xl border text-xs space-y-3 ${
                        courseQuizResult.persistenceStatus === 'failed'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : courseQuizResult.passed
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-sm">
                          Server-Graded Score: {courseQuizResult.scorePercent}% —{' '}
                          {courseQuizResult.passed ? 'PASSED' : 'Try Again'}
                        </strong>
                        {courseQuizResult.eduAwarded > 0 && (
                          <span className="px-2.5 py-1 bg-white border border-emerald-300 rounded-md font-bold text-emerald-800">
                            +{courseQuizResult.eduAwarded} Provisional EDU
                          </span>
                        )}
                      </div>
                      {courseQuizResult.attestationId && (
                        <div className="text-[11px] font-mono text-emerald-800">
                          Server-Graded Attestation ({courseQuizResult.persistenceMode === 'firestore_atomic' ? 'Firestore Durable' : 'In-Memory Session Only'}) · {courseQuizResult.attestationId}
                        </div>
                      )}
                      {courseQuizResult.persistenceStatus === 'provisional_saved' && (
                        <div className="text-[11px] text-slate-700 bg-white/80 border border-slate-200 rounded-md px-2.5 py-1.5">
                          Provisional off-chain demo progress saved to Cloud Firestore preview storage (not an on-chain reward or accredited institution credential).
                        </div>
                      )}
                      {courseQuizResult.persistenceStatus === 'failed' && (
                        <div className="text-[11px] text-red-900 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                          <strong>Provisional Firestore Save Failed:</strong>{' '}
                          {courseQuizResult.persistenceError || 'Could not write provisional progress to Firestore.'}{' '}
                          Your server-graded score above has been preserved.
                        </div>
                      )}
                      {courseQuizResult.certificate && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCert(courseQuizResult.certificate!)}
                            className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
                          >
                            <Award className="w-4 h-4 text-teal-400" />
                            <span>Open Provisional Certificate ({courseQuizResult.certificate.verificationCode})</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                    {courseQuizResult && !courseQuizResult.passed ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCourseQuizResult(null);
                          setCourseAnswers({});
                        }}
                        className="px-5 py-2.5 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                      >
                        Retake Assessment
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {Object.keys(courseAnswers).length}/{activeCourse.quiz.length} questions answered
                      </span>
                    )}
                    {!courseQuizResult && (
                      <button
                        type="submit"
                        disabled={
                          submittingCourse ||
                          Object.keys(courseAnswers).length < activeCourse.quiz.length
                        }
                        className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        {submittingCourse && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Submit &amp; Grade Assessment</span>
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Hero */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <GraduationCap className="w-4 h-4" />
            <span>Learning Academy · Skill Quizzes · Verifiable Certificates</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Learn, Earn Certificates &amp; Collect EDU Tokens
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Complete structured Nigerian academic and tech courses, pass practice drills, earn verifiable certificates stored on Cloud Firestore, and build your Edu Token (EDU) balance.
          </p>
        </section>

        {/* Summary & Sub-Tab Controls */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setActiveSubTab('courses');
                setAcademyFocusTab('courses');
              }}
              className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                activeSubTab === 'courses'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Courses ({LEARNING_COURSES.length})</span>
            </button>
            <button
              onClick={() => {
                setActiveSubTab('quizzes');
                setAcademyFocusTab('quizzes');
              }}
              className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                activeSubTab === 'quizzes'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Practice Quizzes ({PRACTICE_QUIZZES.length})</span>
            </button>
            <button
              onClick={() => {
                setActiveSubTab('certificates');
                setAcademyFocusTab('certificates');
              }}
              className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                activeSubTab === 'certificates'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Certificates &amp; Verify ({userCertificates.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <button
                onClick={() => setCurrentTab('rewards')}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-lg font-bold inline-flex items-center gap-1.5 font-mono tabular-nums"
              >
                <Coins className="w-4 h-4 text-amber-600" />
                <span>{eduWallet?.balance ?? 0} EDU Wallet</span>
              </button>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold"
              >
                Sign In to Save Progress &amp; Earn EDU
              </button>
            )}
          </div>
        </div>

        {/* Courses Tab */}
        {activeSubTab === 'courses' && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {['all', 'UTME & Secondary', 'Undergraduate GST', 'Tech & Engineering', 'Scholarships & Research', 'Civic & Digital Economy'].map(
                  (t) => (
                    <button
                      key={t}
                      onClick={() => setTrackFilter(t)}
                      className={`px-3 py-1.5 rounded-lg font-medium ${
                        trackFilter === t
                          ? 'bg-teal-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t === 'all' ? 'All Tracks' : t}
                    </button>
                  )
                )}
              </div>

              <div className="relative md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Search courses..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>

            {filteredCourses.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                No courses matched your filter. Try clearing the search box or switching tracks.
              </div>
            ) : (
              <div className="responsive-grid-3">
                {filteredCourses.map((course) => {
                  const enroll = enrollmentByCourse[course.id];
                  const cert = certByCourse[course.id];
                  const lessonsDone = enroll?.completedLessonIds.length || 0;
                  const pct = cert
                    ? 100
                    : course.lessons.length > 0
                      ? Math.round((lessonsDone / course.lessons.length) * 100)
                      : 0;
                  return (
                    <div
                      key={course.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 text-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-teal-800">{course.track}</span>
                          <span className="font-mono tabular-nums font-bold text-amber-800 inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5 text-amber-600" />
                            +{course.rewardEdu} EDU
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900 leading-snug">{course.title}</h3>
                        <p className="text-slate-600 leading-relaxed">{course.description}</p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                            {course.lessons.length} Lessons
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {course.estimatedHours}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        {isAuthenticated && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span className="font-mono tabular-nums">
                                {lessonsDone}/{course.lessons.length} lessons ({pct}%)
                              </span>
                              {cert && (
                                <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Certified ({cert.scorePercent}%)
                                </span>
                              )}
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${cert ? 'bg-emerald-600' : 'bg-teal-600'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                        <button
                          onClick={() => openCourse(course)}
                          className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                        >
                          <span>{cert ? 'Review Course & Certificate' : lessonsDone > 0 ? 'Continue Learning' : 'Start Course'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Practice Quizzes Tab */}
        {activeSubTab === 'quizzes' && (
          <div className="space-y-4">
            {activeQuiz ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <button
                      onClick={() => {
                        setActiveQuiz(null);
                        setQuizResult(null);
                      }}
                      className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 mb-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Practice Quizzes</span>
                    </button>
                    <h2 className="text-xl font-bold text-slate-900">{activeQuiz.title}</h2>
                    <p className="text-xs text-slate-500">
                      {activeQuiz.subject} · Pass ≥ {activeQuiz.passScorePercent}% to earn +{activeQuiz.rewardEdu} EDU
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmitPracticeQuiz} className="space-y-4">
                  {activeQuiz.questions.map((q, idx) => {
                    const picked = quizAnswers[q.id];
                    const showFeedback = quizResult !== null;
                    return (
                      <div key={q.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                        <div className="font-bold text-slate-900 text-sm">
                          {idx + 1}. {q.prompt}
                        </div>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = picked === optIdx;
                            const isCorrect = optIdx === q.correctIndex;
                            let cls = 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100';
                            if (showFeedback) {
                              if (isCorrect) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold';
                              else if (isSelected) cls = 'bg-red-50 border-red-300 text-red-900';
                            } else if (isSelected) {
                              cls = 'bg-teal-50 border-teal-600 text-teal-900 font-semibold';
                            }
                            return (
                              <label
                                key={optIdx}
                                className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${cls}`}
                              >
                                <input
                                  type="radio"
                                  name={`pq-${q.id}`}
                                  disabled={showFeedback}
                                  checked={isSelected}
                                  onChange={() =>
                                    setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                  }
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                        {showFeedback && (
                          <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded p-2">
                            {typeof quizResult?.questionResults?.[q.id] === 'boolean' && (
                              <span
                                className={`font-semibold mr-1.5 ${
                                  quizResult.questionResults[q.id]
                                    ? 'text-emerald-700'
                                    : 'text-red-700'
                                }`}
                              >
                                [{quizResult.questionResults[q.id] ? 'Server Verified: Correct' : 'Server Verified: Incorrect'}]
                              </span>
                            )}
                            <strong>Explanation:</strong> {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {quizResult && (
                    <div
                      className={`p-4 rounded-xl border text-xs space-y-2 ${
                        quizResult.persistenceStatus === 'failed'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : quizResult.passed
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <strong className="text-sm block">
                        Server-Graded Score: {quizResult.scorePercent}% —{' '}
                        {quizResult.passed
                          ? quizResult.eduAwarded > 0
                            ? `Passed! +${quizResult.eduAwarded} provisional EDU recorded.`
                            : quizResult.persistenceStatus === 'failed'
                              ? 'Passed (Server Graded — Provisional Save Pending)'
                              : 'Passed! (Provisional reward already claimed on previous pass)'
                          : `Need ${activeQuiz.passScorePercent}%+ to pass.`}
                      </strong>
                      {quizResult.attestationId && (
                        <div className="text-[11px] font-mono text-emerald-800">
                          Server-Graded Attestation ({quizResult.persistenceMode === 'firestore_atomic' ? 'Firestore Durable' : 'In-Memory Session Only'}) · {quizResult.attestationId}
                        </div>
                      )}
                      {quizResult.persistenceStatus === 'provisional_saved' && (
                        <div className="text-[11px] text-slate-700 bg-white/80 border border-slate-200 rounded-md px-2.5 py-1.5">
                          Provisional off-chain quiz completion saved to Cloud Firestore preview ledger.
                        </div>
                      )}
                      {quizResult.persistenceStatus === 'failed' && (
                        <div className="text-[11px] text-red-900 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                          <strong>Provisional Firestore Save Failed:</strong>{' '}
                          {quizResult.persistenceError || 'Could not save quiz record to Firestore.'}{' '}
                          Your server-graded score above has been preserved.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                    {quizResult ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuizResult(null);
                          setQuizAnswers({});
                        }}
                        className="px-5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                      >
                        Practice Again
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={
                          submittingQuiz ||
                          Object.keys(quizAnswers).length < activeQuiz.questions.length
                        }
                        className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        {submittingQuiz && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Submit Quiz</span>
                      </button>
                    )}
                  </div>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                    <button
                      type="button"
                      onClick={() => setQuizFilterMode('all')}
                      className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                        quizFilterMode === 'all'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Quizzes ({PRACTICE_QUIZZES.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuizFilterMode('passed')}
                      className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                        quizFilterMode === 'passed'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      My Passed Attempts ({Object.keys(passedQuizById).length})
                    </button>
                  </div>

                  <div className="relative sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={quizSearch}
                      onChange={(e) => setQuizSearch(e.target.value)}
                      placeholder="Search practice quizzes..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-600"
                    />
                  </div>
                </div>

                {filteredQuizzes.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                    {quizFilterMode === 'passed'
                      ? 'You have not passed any practice quiz yet. Switch to All Quizzes to take your first drill.'
                      : 'No quizzes matched your search.'}
                  </div>
                ) : (
                  <div className="responsive-grid-3">
                    {filteredQuizzes.map((quiz) => {
                      const completed = passedQuizById[quiz.id];
                      return (
                        <div
                          key={quiz.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 text-xs"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-teal-800">{quiz.subject}</span>
                              <span className="font-mono tabular-nums font-bold text-amber-800">
                                +{quiz.rewardEdu} EDU
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900">{quiz.title}</h3>
                            <p className="text-slate-600 leading-relaxed">{quiz.description}</p>
                            <div className="text-[11px] text-slate-500">
                              {quiz.questions.length} Questions · {quiz.durationMinutes} mins · Pass ≥ {quiz.passScorePercent}%
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-100 space-y-2">
                            {completed && (
                              <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Passed ({completed.scorePercent}%) · Reward Claimed</span>
                              </div>
                            )}
                            <button
                              onClick={() => {
                                setActiveQuiz(quiz);
                                setQuizAnswers({});
                                setQuizResult(null);
                              }}
                              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                            >
                              {completed ? 'Retake Practice Drill' : 'Start Quiz & Earn EDU'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Certificates & Public Verification Tab */}
        {activeSubTab === 'certificates' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-teal-700" />
                  <span>My Earned Course Certificates ({userCertificates.length})</span>
                </h2>

                {!isAuthenticated ? (
                  <p className="text-xs text-slate-600">
                    Sign in with Google and complete any Learning Academy course to earn verifiable digital certificates.
                  </p>
                ) : userCertificates.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    You have not earned a certificate yet. Complete any course assessment with 70%+ to receive a provisional off-chain demo certificate and EDU reward.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {userCertificates.map((cert) => (
                      <div
                        key={cert.id}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="text-[11px] font-mono font-bold text-teal-800">
                            {cert.verificationCode}
                          </div>
                          <strong className="text-sm text-slate-900 block">{cert.courseTitle}</strong>
                          <div className="text-slate-600">
                            Score: <strong>{cert.scorePercent}%</strong> · Track: {cert.track}
                            {cert.schoolName ? ` · ${cert.schoolName}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => setSelectedCert(cert)}
                            className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold"
                          >
                            View
                          </button>
                          <button
                            onClick={() => downloadCertificateHtml(cert)}
                            className="px-3 py-1.5 bg-teal-700 text-white rounded-lg font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Public Certificate Lookup */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">Lookup Demo Certificate</h3>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Enter an EduSphere preview code (e.g. <span className="font-mono">EDU-CERT-...</span>) to inspect its provisional record in Cloud Firestore preview storage.
              </p>
              <form onSubmit={handleVerifyLookup} className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    placeholder="EDU-CERT-XXXX-XXXXXX"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono uppercase text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg"
                >
                  {lookupLoading ? 'Checking Firestore...' : 'Lookup Record'}
                </button>
              </form>

              {lookupResult === 'not_found' && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg">
                  No certificate matched that verification code.
                </div>
              )}

              {lookupResult && lookupResult !== 'not_found' && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg space-y-1">
                  <div className="font-bold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Provisional Demo Record Found</span>
                  </div>
                  <div><strong>Recipient:</strong> {lookupResult.recipientName}</div>
                  {lookupResult.schoolName && <div><strong>School:</strong> {lookupResult.schoolName}</div>}
                  <div><strong>Course:</strong> {lookupResult.courseTitle}</div>
                  <div><strong>Score:</strong> {lookupResult.scorePercent}%</div>
                  <div><strong>Issued:</strong> {lookupResult.issuedAt.split('T')[0]}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Certificate Modal */}
      {selectedCert && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 border-4 border-double border-teal-700 space-y-5 relative">
            <button
              onClick={() => setSelectedCert(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-2">
              <div className="text-xs font-bold uppercase tracking-widest text-teal-700">
                EduSphere Nigeria · Provisional Off-Chain Demo Certificate
              </div>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">
                Certificate of Completion
              </h2>
              <p className="text-xs text-slate-500">This certifies that</p>
              <div className="text-2xl font-bold text-teal-800 pt-1">{selectedCert.recipientName}</div>
              {selectedCert.schoolName && (
                <div className="text-xs font-medium text-slate-600">{selectedCert.schoolName}</div>
              )}
              <p className="text-xs text-slate-600 max-w-md mx-auto pt-2">
                has completed all required lessons and passed the official mastery assessment for
              </p>
              <div className="text-lg font-bold text-slate-900">{selectedCert.courseTitle}</div>
              <div className="text-xs text-slate-600">
                Track: <strong>{selectedCert.track}</strong> · Score: <strong>{selectedCert.scorePercent}%</strong>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div>
                <div><strong>Issued By:</strong> {selectedCert.issuedBy}</div>
                <div><strong>Date:</strong> {(selectedCert.issuedAt || '').split('T')[0]}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Verification Code</div>
                <div className="font-mono font-bold text-slate-900">{selectedCert.verificationCode}</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const summary = `EduSphere Nigeria Verified Certificate\nRecipient: ${selectedCert.recipientName}\nCourse: ${selectedCert.courseTitle} (${selectedCert.scorePercent}%)\nVerification Code: ${selectedCert.verificationCode}`;
                  try {
                    await navigator.clipboard?.writeText(summary);
                    showToast(`Copied verification code ${selectedCert.verificationCode} to clipboard.`, 'success');
                  } catch {
                    showToast(`Verification Code: ${selectedCert.verificationCode}`, 'info');
                  }
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>Copy Verification Details</span>
              </button>
              <button
                onClick={() => downloadCertificateHtml(selectedCert)}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Download Certificate (.html)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
