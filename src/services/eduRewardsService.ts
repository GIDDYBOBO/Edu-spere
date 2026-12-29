import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  setDoc,
  runTransaction,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, OperationType, handleFirestoreError } from '../lib/firebase';
import {
  CourseCertificate,
  CourseEnrollment,
  EduLedgerTransaction,
  EduWallet,
  LearningCourse,
  PracticeQuiz,
  QuizAttemptRecord,
  ResourceBountyRequest,
  RewardCatalogItem,
  RewardRedemption,
  UserProfile,
} from '../types';
import {
  assertValidServerGradedAssessment,
  type ServerAttestedLearningSummary,
  type ServerGradedAssessmentResult,
} from './academyAssessmentGuard';

export type { ServerAttestedLearningSummary, ServerGradedAssessmentResult };

function tsToIso(val: unknown): string {
  if (!val) return '';
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date })?.toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return '';
}

function stripUndefinedDeep<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === 'object' && !(obj instanceof Timestamp)) {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = stripUndefinedDeep(v);
      }
    }
    return result as T;
  }
  return obj;
}

function makeVerificationCode(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const timePart = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${timePart}-${rand}`;
}

export async function ensureEduWalletExists(uid: string): Promise<EduWallet> {
  if (!isFirebaseConfigured || !db) {
    return {
      uid,
      balance: 0,
      totalEarned: 0,
      totalSpent: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  const walletRef = doc(db, 'edu_wallets', uid);
  try {
    const snap = await getDoc(walletRef);
    if (!snap.exists()) {
      await setDoc(walletRef, {
        uid,
        balance: 0,
        totalEarned: 0,
        totalSpent: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        balance: 0,
        totalEarned: 0,
        totalSpent: 0,
        updatedAt: new Date().toISOString(),
      };
    }
    const d = snap.data();
    return {
      uid: d.uid || uid,
      balance: Number(d.balance || 0),
      totalEarned: Number(d.totalEarned || 0),
      totalSpent: Number(d.totalSpent || 0),
      lastTxId: d.lastTxId || undefined,
      updatedAt: tsToIso(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `edu_wallets/${uid}`);
  }
}

export function subscribeEduWallet(
  uid: string,
  onChange: (wallet: EduWallet) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const walletRef = doc(db, 'edu_wallets', uid);
  return onSnapshot(
    walletRef,
    (snap) => {
      if (!snap.exists()) {
        onChange({
          uid,
          balance: 0,
          totalEarned: 0,
          totalSpent: 0,
          updatedAt: new Date().toISOString(),
        });
        return;
      }
      const d = snap.data();
      onChange({
        uid: d.uid || uid,
        balance: Number(d.balance || 0),
        totalEarned: Number(d.totalEarned || 0),
        totalSpent: Number(d.totalSpent || 0),
        lastTxId: d.lastTxId || undefined,
        updatedAt: tsToIso(d.updatedAt),
      });
    },
    (err) => {
      console.warn('Edu wallet listener notice:', err);
    }
  );
}

export function subscribeEduLedger(
  uid: string,
  onChange: (items: EduLedgerTransaction[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(
    collection(db, 'edu_token_ledger'),
    where('uid', '==', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: EduLedgerTransaction[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            uid: data.uid || uid,
            direction: (data.direction === 'debit' ? 'debit' : 'credit') as 'credit' | 'debit',
            amount: Number(data.amount || 0),
            sourceType: data.sourceType,
            sourceRefId: data.sourceRefId || '',
            description: data.description || '',
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onChange(items);
    },
    (err) => {
      console.warn('Edu ledger listener notice:', err);
    }
  );
}

export function subscribeUserEnrollments(
  uid: string,
  onChange: (items: CourseEnrollment[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'course_enrollments'), where('uid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: CourseEnrollment[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          uid: data.uid || uid,
          courseId: data.courseId || '',
          completedLessonIds: Array.isArray(data.completedLessonIds) ? data.completedLessonIds : [],
          completed: Boolean(data.completed),
          bestScorePercent: Number(data.bestScorePercent || 0),
          certificateId: data.certificateId || undefined,
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      onChange(list);
    },
    (err) => {
      console.warn('Course enrollments listener notice:', err);
    }
  );
}

export function subscribeUserCertificates(
  uid: string,
  onChange: (items: CourseCertificate[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'certificates'), where('uid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: CourseCertificate[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            verificationCode: data.verificationCode || '',
            uid: data.uid || uid,
            recipientName: data.recipientName || '',
            schoolName: data.schoolName || undefined,
            courseId: data.courseId || '',
            courseTitle: data.courseTitle || '',
            track: data.track || '',
            scorePercent: Number(data.scorePercent || 0),
            issuedBy: data.issuedBy || 'EduSphere Nigeria Academy',
            issuedAt: tsToIso(data.issuedAt),
          };
        })
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
      onChange(list);
    },
    (err) => {
      console.warn('Certificates listener notice:', err);
    }
  );
}

export function subscribeUserQuizAttempts(
  uid: string,
  onChange: (items: QuizAttemptRecord[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'quiz_attempts'), where('uid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: QuizAttemptRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            uid: data.uid || uid,
            quizId: data.quizId || '',
            quizTitle: data.quizTitle || '',
            scorePercent: Number(data.scorePercent || 0),
            passed: Boolean(data.passed),
            rewardEduAwarded: Number(data.rewardEduAwarded || 0),
            completedAt: tsToIso(data.completedAt),
          };
        })
        .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
      onChange(list);
    },
    (err) => {
      console.warn('Quiz attempts listener notice:', err);
    }
  );
}

export function subscribeUserRedemptions(
  uid: string,
  onChange: (items: RewardRedemption[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(
    collection(db, 'reward_redemptions'),
    where('uid', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RewardRedemption[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            uid: data.uid || uid,
            rewardId: data.rewardId || '',
            rewardTitle: data.rewardTitle || '',
            costEdu: Number(data.costEdu || 0),
            redemptionCode: data.redemptionCode || '',
            redeemedAt: tsToIso(data.redeemedAt),
          };
        })
        .sort((a, b) => (b.redeemedAt || '').localeCompare(a.redeemedAt || ''));
      onChange(list);
    },
    (err) => {
      console.warn('Reward redemptions listener notice:', err);
    }
  );
}

export async function markCourseLessonCompleteInFirestore(
  course: LearningCourse,
  lessonId: string,
  uid: string
): Promise<void> {
  const enrollmentId = `${uid}__${course.id}`;
  const ref = doc(db, 'course_enrollments', enrollmentId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          id: enrollmentId,
          uid,
          courseId: course.id,
          completedLessonIds: [lessonId],
          completed: false,
          bestScorePercent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingIds: string[] = Array.isArray(snap.data().completedLessonIds)
          ? snap.data().completedLessonIds
          : [];
        const merged = existingIds.includes(lessonId)
          ? existingIds
          : [...existingIds, lessonId].slice(0, 30);
        tx.update(ref, {
          completedLessonIds: merged,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `course_enrollments/${enrollmentId}`);
  }
}

export async function submitServerGradedAssessment(params: {
  assessmentType: 'course_assessment' | 'practice_quiz';
  activityId: string;
  answers: Record<string, number>;
  completedLessonIds?: string[];
}): Promise<ServerGradedAssessmentResult> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google before submitting an assessment.');
  }
  const idToken = await currentUser.getIdToken();
  const resp = await fetch('/api/academy/submit-assessment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      assessmentType: params.assessmentType,
      activityId: params.activityId,
      answers: params.answers,
      completedLessonIds: params.completedLessonIds,
    }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    scorePercent?: number;
    correctCount?: number;
    totalQuestions?: number;
    passScorePercent?: number;
    passed?: boolean;
    questionResults?: Record<string, boolean>;
    canonicalActivityId?: string;
    attestation?: ServerAttestedLearningSummary | null;
    persistenceMode?: 'firestore_atomic' | 'in_memory_session_only';
  };
  if (!resp.ok || !json.ok || typeof json.scorePercent !== 'number') {
    throw new Error(json.error || 'Unable to verify assessment answers on server.');
  }

  const normalizedResults: Record<string, boolean> = {};
  if (json.questionResults && typeof json.questionResults === 'object') {
    for (const [k, v] of Object.entries(json.questionResults)) {
      normalizedResults[k] = Boolean(v);
    }
  }

  const result: ServerGradedAssessmentResult = {
    scorePercent: json.scorePercent,
    correctCount: Number(json.correctCount || 0),
    totalQuestions: Number(json.totalQuestions || 0),
    passScorePercent: Number(json.passScorePercent || 0),
    passed: Boolean(json.passed),
    questionResults: normalizedResults,
    canonicalActivityId: String(json.canonicalActivityId || ''),
    attestation: json.attestation || null,
    persistenceMode: json.persistenceMode || 'in_memory_session_only',
  };

  if (result.passed && (!result.attestation || !result.attestation.attestationSignature)) {
    throw new Error(
      'Server graded the assessment as passing but did not return a valid attestation signature.'
    );
  }

  return result;
}

export async function verifyAttestationWithServer(
  serverGrade: ServerGradedAssessmentResult,
  expectedCanonicalActivityId: string
): Promise<{
  verified: true;
  authority: 'server_hmac_sha256';
  persistenceMode: 'firestore_atomic' | 'in_memory_session_only';
  attestationId: string;
}> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with Google before verifying your assessment attestation.');
  }
  if (!serverGrade.attestation) {
    throw new Error('No server attestation record found to verify.');
  }
  const idToken = await currentUser.getIdToken();
  const resp = await fetch('/api/academy/verify-attestation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      attestation: serverGrade.attestation,
      canonicalActivityId: expectedCanonicalActivityId,
    }),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    verified?: boolean;
    error?: string;
    authority?: 'server_hmac_sha256';
    persistenceMode?: 'firestore_atomic' | 'in_memory_session_only';
    attestationId?: string;
  };
  if (!resp.ok || !json.ok || !json.verified) {
    throw new Error(
      json.error || 'Server rejected learning attestation during cryptographic verification.'
    );
  }
  return {
    verified: true,
    authority: json.authority || 'server_hmac_sha256',
    persistenceMode: json.persistenceMode || 'in_memory_session_only',
    attestationId: String(json.attestationId || serverGrade.attestation.attestationId),
  };
}

export async function completeCourseAndIssueCertificate(
  course: LearningCourse,
  serverGrade: ServerGradedAssessmentResult,
  actor: UserProfile
): Promise<{
  passed: boolean;
  certificate?: CourseCertificate;
  eduAwarded: number;
  provisionalClientRecord?: boolean;
}> {
  const uid = actor.id;
  // Preflight client shape check only; cryptographic check runs on backend below.
  const validated = assertValidServerGradedAssessment({
    serverGrade,
    uid,
    expectedCanonicalActivityId: `course:${course.id}`,
    expectedPassScorePercent: course.passScorePercent,
    expectedRewardEdu: course.rewardEdu,
  });

  const scorePercent = validated.scorePercent;
  const passed = validated.passed;
  const enrollmentId = `${uid}__${course.id}`;
  const certId = `${uid}__${course.id}`;
  const enrollmentRef = doc(db, 'course_enrollments', enrollmentId);
  const certRef = doc(db, 'certificates', certId);

  if (!passed) {
    // Update bestScorePercent on enrollment without issuing certificate or EDU
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(enrollmentRef);
        if (!snap.exists()) {
          tx.set(enrollmentRef, {
            id: enrollmentId,
            uid,
            courseId: course.id,
            completedLessonIds: course.lessons.map((l) => l.id),
            completed: false,
            bestScorePercent: scorePercent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const prevBest = Number(snap.data().bestScorePercent || 0);
          tx.update(enrollmentRef, {
            bestScorePercent: Math.max(prevBest, scorePercent),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `course_enrollments/${enrollmentId}`);
    }
    return { passed: false, eduAwarded: 0 };
  }

  // Enforce server-side cryptographic HMAC, UID, expiry, and single-use nonce verification
  // BEFORE creating any provisional demo certificate or EDU ledger entry.
  await verifyAttestationWithServer(serverGrade, `course:${course.id}`);

  await ensureEduWalletExists(uid);

  const txRef = doc(collection(db, 'edu_token_ledger'));
  const walletRef = doc(db, 'edu_wallets', uid);
  const verificationCode = makeVerificationCode('EDU-CERT');

  try {
    let eduAwarded = 0;
    let issuedCert: CourseCertificate | undefined;

    await runTransaction(db, async (tx) => {
      const [enrollSnap, certSnap, walletSnap] = await Promise.all([
        tx.get(enrollmentRef),
        tx.get(certRef),
        tx.get(walletRef),
      ]);

      const alreadyCertified = certSnap.exists();
      const prevBest = enrollSnap.exists() ? Number(enrollSnap.data().bestScorePercent || 0) : 0;
      const allLessons = course.lessons.map((l) => l.id);

      if (!enrollSnap.exists()) {
        tx.set(enrollmentRef, {
          id: enrollmentId,
          uid,
          courseId: course.id,
          completedLessonIds: allLessons,
          completed: true,
          bestScorePercent: scorePercent,
          certificateId: certId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(enrollmentRef, {
          completedLessonIds: allLessons,
          completed: true,
          bestScorePercent: Math.max(prevBest, scorePercent),
          certificateId: certId,
          updatedAt: serverTimestamp(),
        });
      }

      if (!alreadyCertified) {
        const certPayload = stripUndefinedDeep({
          id: certId,
          verificationCode,
          uid,
          recipientName: (actor.fullName || 'EduSphere Learner').slice(0, 120),
          schoolName: actor.schoolName?.trim() ? actor.schoolName.trim().slice(0, 200) : undefined,
          courseId: course.id,
          courseTitle: course.title.slice(0, 200),
          track: course.track.slice(0, 80),
          scorePercent,
          issuedBy: course.instructorOrBody.slice(0, 160),
          issuedAt: serverTimestamp(),
        });
        tx.set(certRef, certPayload);

        const currentBal = walletSnap.exists() ? Number(walletSnap.data().balance || 0) : 0;
        const currentEarned = walletSnap.exists() ? Number(walletSnap.data().totalEarned || 0) : 0;
        eduAwarded = validated.eduAwarded;

        tx.set(txRef, {
          id: txRef.id,
          uid,
          direction: 'credit',
          amount: eduAwarded,
          sourceType: 'course_certificate',
          sourceRefId: certId,
          description: `Completed course "${course.title}" (${scorePercent}%)`.slice(0, 300),
          createdAt: serverTimestamp(),
        });

        tx.update(walletRef, {
          balance: currentBal + eduAwarded,
          totalEarned: currentEarned + eduAwarded,
          lastTxId: txRef.id,
          updatedAt: serverTimestamp(),
        });

        issuedCert = {
          id: certId,
          verificationCode,
          uid,
          recipientName: actor.fullName || 'EduSphere Learner',
          schoolName: actor.schoolName,
          courseId: course.id,
          courseTitle: course.title,
          track: course.track,
          scorePercent,
          issuedBy: course.instructorOrBody,
          issuedAt: new Date().toISOString(),
        };
      } else {
        const d = certSnap.data();
        issuedCert = {
          id: certId,
          verificationCode: d.verificationCode,
          uid: d.uid,
          recipientName: d.recipientName,
          schoolName: d.schoolName || undefined,
          courseId: d.courseId,
          courseTitle: d.courseTitle,
          track: d.track,
          scorePercent: Number(d.scorePercent || scorePercent),
          issuedBy: d.issuedBy,
          issuedAt: tsToIso(d.issuedAt),
        };
      }
    });

    return {
      passed: true,
      certificate: issuedCert,
      eduAwarded,
      provisionalClientRecord: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `certificates/${certId}`);
  }
}

export async function completePracticeQuizInFirestore(
  quiz: PracticeQuiz,
  serverGrade: ServerGradedAssessmentResult,
  actor: UserProfile
): Promise<{
  passed: boolean;
  eduAwarded: number;
  alreadyClaimed: boolean;
  provisionalClientRecord?: boolean;
}> {
  const uid = actor.id;
  // Preflight client shape check only; cryptographic check runs on backend below.
  const validated = assertValidServerGradedAssessment({
    serverGrade,
    uid,
    expectedCanonicalActivityId: `quiz:${quiz.id}`,
    expectedPassScorePercent: quiz.passScorePercent,
    expectedRewardEdu: quiz.rewardEdu,
  });

  if (!validated.passed) {
    return { passed: false, eduAwarded: 0, alreadyClaimed: false };
  }

  // Enforce server-side cryptographic HMAC, UID, expiry, and single-use nonce verification
  // BEFORE creating any provisional demo quiz attempt or EDU ledger entry.
  await verifyAttestationWithServer(serverGrade, `quiz:${quiz.id}`);

  const scorePercent = validated.scorePercent;
  await ensureEduWalletExists(uid);

  const attemptId = `${uid}__${quiz.id}`;
  const attemptRef = doc(db, 'quiz_attempts', attemptId);
  const walletRef = doc(db, 'edu_wallets', uid);
  const txRef = doc(collection(db, 'edu_token_ledger'));

  try {
    let eduAwarded = 0;
    let alreadyClaimed = false;

    await runTransaction(db, async (tx) => {
      const [attemptSnap, walletSnap] = await Promise.all([
        tx.get(attemptRef),
        tx.get(walletRef),
      ]);

      if (attemptSnap.exists()) {
        alreadyClaimed = true;
        return;
      }

      eduAwarded = validated.eduAwarded;
      const currentBal = walletSnap.exists() ? Number(walletSnap.data().balance || 0) : 0;
      const currentEarned = walletSnap.exists() ? Number(walletSnap.data().totalEarned || 0) : 0;

      tx.set(attemptRef, {
        id: attemptId,
        uid,
        quizId: quiz.id,
        quizTitle: quiz.title.slice(0, 200),
        scorePercent,
        passed: true,
        rewardEduAwarded: eduAwarded,
        completedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txRef.id,
        uid,
        direction: 'credit',
        amount: eduAwarded,
        sourceType: 'quiz_completion',
        sourceRefId: attemptId,
        description: `Passed practice quiz "${quiz.title}" (${scorePercent}%)`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: currentBal + eduAwarded,
        totalEarned: currentEarned + eduAwarded,
        lastTxId: txRef.id,
        updatedAt: serverTimestamp(),
      });
    });

    return { passed: true, eduAwarded, alreadyClaimed, provisionalClientRecord: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `quiz_attempts/${attemptId}`);
  }
}

export async function lookupCertificateByCode(code: string): Promise<CourseCertificate | null> {
  const cleaned = code.trim().toUpperCase();
  if (!cleaned) return null;
  try {
    const q = query(
      collection(db, 'certificates'),
      where('verificationCode', '==', cleaned),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0].data();
    return {
      id: d.id || snap.docs[0].id,
      verificationCode: d.verificationCode || cleaned,
      uid: d.uid || '',
      recipientName: d.recipientName || '',
      schoolName: d.schoolName || undefined,
      courseId: d.courseId || '',
      courseTitle: d.courseTitle || '',
      track: d.track || '',
      scorePercent: Number(d.scorePercent || 0),
      issuedBy: d.issuedBy || 'EduSphere Nigeria Academy',
      issuedAt: tsToIso(d.issuedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'certificates');
  }
}

export async function redeemRewardInFirestore(
  reward: RewardCatalogItem,
  uid: string
): Promise<RewardRedemption> {
  await ensureEduWalletExists(uid);

  const walletRef = doc(db, 'edu_wallets', uid);
  const redemptionRef = doc(collection(db, 'reward_redemptions'));
  const txRef = doc(collection(db, 'edu_token_ledger'));
  const redemptionCode = makeVerificationCode('EDU-RWD');

  try {
    await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      const currentBal = walletSnap.exists() ? Number(walletSnap.data().balance || 0) : 0;
      const currentSpent = walletSnap.exists() ? Number(walletSnap.data().totalSpent || 0) : 0;

      if (currentBal < reward.costEdu) {
        throw new Error(`Insufficient EDU balance. You need ${reward.costEdu} EDU.`);
      }

      tx.set(redemptionRef, {
        id: redemptionRef.id,
        uid,
        rewardId: reward.id,
        rewardTitle: reward.title.slice(0, 200),
        costEdu: reward.costEdu,
        redemptionCode,
        redeemedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txRef.id,
        uid,
        direction: 'debit',
        amount: reward.costEdu,
        sourceType: 'reward_redemption',
        sourceRefId: redemptionRef.id,
        description: `Redeemed reward "${reward.title}"`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: currentBal - reward.costEdu,
        totalSpent: currentSpent + reward.costEdu,
        lastTxId: txRef.id,
        updatedAt: serverTimestamp(),
      });
    });

    return {
      id: redemptionRef.id,
      uid,
      rewardId: reward.id,
      rewardTitle: reward.title,
      costEdu: reward.costEdu,
      redemptionCode,
      redeemedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Insufficient EDU')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `reward_redemptions/${redemptionRef.id}`);
  }
}

// ------------------------------------------------------------
// MATERIAL REQUESTS & EDU BOUNTIES (RESOURCES EXCHANGE)
// ------------------------------------------------------------

export function subscribeResourceRequests(
  onChange: (items: ResourceBountyRequest[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(
    collection(db, 'resource_requests'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ResourceBountyRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title || '',
          subject: data.subject || '',
          educationLevel: data.educationLevel || '',
          institutionId: data.institutionId || undefined,
          institutionName: data.institutionName || undefined,
          courseDepartment: data.courseDepartment || undefined,
          details: data.details || '',
          bountyAmount: Number(data.bountyAmount || 0),
          requesterUid: data.requesterUid || '',
          requesterName: data.requesterName || 'Student',
          status: data.status || 'open',
          fulfillerUid: data.fulfillerUid || undefined,
          fulfillerName: data.fulfillerName || undefined,
          fulfilledResourceId: data.fulfilledResourceId || undefined,
          fulfilledResourceTitle: data.fulfilledResourceTitle || undefined,
          fulfilledNotes: data.fulfilledNotes || undefined,
          fulfilledUrl: data.fulfilledUrl || undefined,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      onChange(items);
    },
    (err) => {
      console.warn('Resource requests listener notice:', err);
    }
  );
}

export async function createResourceBountyRequestInFirestore(
  input: {
    title: string;
    subject: string;
    educationLevel: string;
    institutionId?: string;
    institutionName?: string;
    courseDepartment?: string;
    details: string;
    bountyAmount: number;
  },
  actor: UserProfile
): Promise<void> {
  const uid = actor.id;
  await ensureEduWalletExists(uid);

  const reqRef = doc(collection(db, 'resource_requests'));
  const walletRef = doc(db, 'edu_wallets', uid);
  const txRef = doc(collection(db, 'edu_token_ledger'));
  const amount = Math.round(Number(input.bountyAmount));

  try {
    await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      const currentBal = walletSnap.exists() ? Number(walletSnap.data().balance || 0) : 0;
      const currentSpent = walletSnap.exists() ? Number(walletSnap.data().totalSpent || 0) : 0;
      if (currentBal < amount) {
        throw new Error(`Insufficient EDU balance. You have ${currentBal} EDU.`);
      }

      tx.set(
        reqRef,
        stripUndefinedDeep({
          id: reqRef.id,
          title: input.title.trim().slice(0, 200),
          subject: input.subject.trim().slice(0, 160),
          educationLevel: input.educationLevel.trim().slice(0, 80),
          institutionId: input.institutionId?.trim() ? input.institutionId.trim().slice(0, 128) : undefined,
          institutionName: input.institutionName?.trim() ? input.institutionName.trim().slice(0, 200) : undefined,
          courseDepartment: input.courseDepartment?.trim() ? input.courseDepartment.trim().slice(0, 120) : undefined,
          details: input.details.trim().slice(0, 1200),
          bountyAmount: amount,
          requesterUid: uid,
          requesterName: (actor.fullName || 'Student').slice(0, 120),
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      tx.set(txRef, {
        id: txRef.id,
        uid,
        direction: 'debit',
        amount,
        sourceType: 'resource_bounty_lock',
        sourceRefId: reqRef.id,
        description: `Locked ${amount} EDU bounty for material request "${input.title.trim().slice(0, 80)}"`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: currentBal - amount,
        totalSpent: currentSpent + amount,
        lastTxId: txRef.id,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Insufficient EDU')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `resource_requests/${reqRef.id}`);
  }
}

export async function submitResourceFulfillmentInFirestore(
  requestId: string,
  input: {
    fulfilledResourceTitle: string;
    fulfilledNotes: string;
    fulfilledUrl?: string;
    subject: string;
    educationLevel: string;
    institutionId?: string;
    institutionName?: string;
    courseDepartment?: string;
  },
  actor: UserProfile
): Promise<void> {
  const reqRef = doc(db, 'resource_requests', requestId);
  const sharedRef = doc(collection(db, 'shared_resources'));

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Material request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'open') {
        throw new Error('This request already has a pending or completed submission.');
      }
      if (reqData.requesterUid === actor.id) {
        throw new Error('You cannot fulfill your own material request.');
      }

      tx.set(
        sharedRef,
        stripUndefinedDeep({
          id: sharedRef.id,
          title: input.fulfilledResourceTitle.trim().slice(0, 200),
          category: 'Past Questions',
          educationLevel: input.educationLevel.trim().slice(0, 80),
          targetSubject: input.subject.trim().slice(0, 160),
          institutionId: input.institutionId?.trim() ? input.institutionId.trim().slice(0, 128) : undefined,
          institutionName: input.institutionName?.trim() ? input.institutionName.trim().slice(0, 200) : undefined,
          courseDepartment: input.courseDepartment?.trim() ? input.courseDepartment.trim().slice(0, 120) : undefined,
          description: input.fulfilledNotes.trim().slice(0, 1200),
          resourceUrl: input.fulfilledUrl?.trim() ? input.fulfilledUrl.trim().slice(0, 400) : undefined,
          fileFormat: input.fulfilledUrl?.trim() ? 'External Link' : 'Study Notes (.txt)',
          authorUid: actor.id,
          authorName: (actor.fullName || 'Student Contributor').slice(0, 120),
          downloadCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      tx.update(
        reqRef,
        stripUndefinedDeep({
          status: 'submitted',
          fulfillerUid: actor.id,
          fulfillerName: (actor.fullName || 'Student Contributor').slice(0, 120),
          fulfilledResourceId: sharedRef.id,
          fulfilledResourceTitle: input.fulfilledResourceTitle.trim().slice(0, 200),
          fulfilledNotes: input.fulfilledNotes.trim().slice(0, 1200),
          fulfilledUrl: input.fulfilledUrl?.trim() ? input.fulfilledUrl.trim().slice(0, 400) : undefined,
          updatedAt: serverTimestamp(),
        })
      );
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('cannot fulfill') || err.message.includes('already'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `resource_requests/${requestId}`);
  }
}

export async function approveResourceBountyPayoutInFirestore(
  requestItem: ResourceBountyRequest
): Promise<void> {
  if (!requestItem.fulfillerUid) throw new Error('No fulfiller found for this request.');
  const reqRef = doc(db, 'resource_requests', requestItem.id);
  const recipientWalletRef = doc(db, 'edu_wallets', requestItem.fulfillerUid);
  const txRef = doc(collection(db, 'edu_token_ledger'));

  try {
    await runTransaction(db, async (tx) => {
      const [reqSnap, walletSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(recipientWalletRef),
      ]);
      if (!reqSnap.exists()) throw new Error('Request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'submitted') {
        throw new Error('Request is not awaiting verification.');
      }
      const bounty = Number(reqData.bountyAmount || 0);
      const fulfillerUid = String(reqData.fulfillerUid);

      tx.update(reqRef, {
        status: 'fulfilled',
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txRef.id,
        uid: fulfillerUid,
        direction: 'credit',
        amount: bounty,
        sourceType: 'resource_bounty_payout',
        sourceRefId: requestItem.id,
        description: `Awarded ${bounty} EDU bounty for material "${requestItem.title.slice(0, 80)}"`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      if (!walletSnap.exists()) {
        tx.set(recipientWalletRef, {
          uid: fulfillerUid,
          balance: bounty,
          totalEarned: bounty,
          totalSpent: 0,
          lastTxId: txRef.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const curBal = Number(walletSnap.data().balance || 0);
        const curEarned = Number(walletSnap.data().totalEarned || 0);
        tx.update(recipientWalletRef, {
          balance: curBal + bounty,
          totalEarned: curEarned + bounty,
          lastTxId: txRef.id,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `resource_requests/${requestItem.id}`);
  }
}

export async function reopenResourceRequestInFirestore(requestId: string): Promise<void> {
  const reqRef = doc(db, 'resource_requests', requestId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists()) return;
      if (snap.data().status !== 'submitted') return;
      tx.update(reqRef, {
        status: 'open',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `resource_requests/${requestId}`);
  }
}
