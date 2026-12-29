export interface ServerAttestedLearningSummary {
  attestationId: string;
  attestationVersion: 1;
  uid: string;
  assessmentType: 'course_assessment' | 'practice_quiz';
  activityKind: 'course_completion' | 'quiz_completion';
  canonicalActivityId: string;
  catalogActivityId: string;
  title: string;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  passScorePercent: number;
  passed: boolean;
  serverAuthoritativeRewardUnits: number;
  completedLessonsCount?: number;
  requiredLessonsCount?: number;
  verifiedAt: string;
  expiresAt?: string;
  nonce?: string;
  source: 'server_graded_assessment';
  attestationSignature: string;
  durablePersisted: boolean;
}

export interface ServerGradedAssessmentResult {
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  passScorePercent: number;
  passed: boolean;
  questionResults: Record<string, boolean>;
  canonicalActivityId: string;
  attestation: ServerAttestedLearningSummary | null;
  persistenceMode: 'firestore_atomic' | 'in_memory_session_only';
}

/**
 * CLIENT PREFLIGHT SHAPE & FORMAT VALIDATOR ONLY — NOT CRYPTOGRAPHIC VERIFICATION.
 *
 * The browser does NOT possess the server HMAC signing secret and CANNOT verify
 * cryptographic authenticity. Callers MUST treat this strictly as a client-side
 * structural sanity guard and MUST follow up with backend verification via
 * `POST /api/academy/verify-attestation` before relying on any passing result.
 */
export function validateClientAssessmentShape(params: {
  serverGrade: ServerGradedAssessmentResult;
  uid: string;
  expectedCanonicalActivityId: string;
  expectedPassScorePercent: number;
  expectedRewardEdu: number;
  nowMs?: number;
}): {
  passed: boolean;
  scorePercent: number;
  eduAwarded: number;
  preflightOnly: true;
} {
  const { serverGrade, uid, expectedCanonicalActivityId, expectedPassScorePercent, expectedRewardEdu } =
    params;

  if (!serverGrade || typeof serverGrade !== 'object' || Array.isArray(serverGrade)) {
    throw new Error('Server-attested grading result object is required before recording rewards.');
  }

  if (!uid || typeof uid !== 'string' || !uid.trim()) {
    throw new Error('Authenticated user UID is required to validate assessment attestation.');
  }

  if (serverGrade.canonicalActivityId !== expectedCanonicalActivityId) {
    throw new Error(
      `Assessment activity mismatch: expected "${expectedCanonicalActivityId}", received "${String(
        serverGrade.canonicalActivityId || ''
      )}".`
    );
  }

  if (
    typeof serverGrade.totalQuestions !== 'number' ||
    !Number.isInteger(serverGrade.totalQuestions) ||
    serverGrade.totalQuestions <= 0
  ) {
    throw new Error('Invalid server grading totalQuestions count.');
  }

  if (
    typeof serverGrade.correctCount !== 'number' ||
    !Number.isInteger(serverGrade.correctCount) ||
    serverGrade.correctCount < 0 ||
    serverGrade.correctCount > serverGrade.totalQuestions
  ) {
    throw new Error('Invalid server grading correctCount.');
  }

  if (
    typeof serverGrade.scorePercent !== 'number' ||
    !Number.isFinite(serverGrade.scorePercent) ||
    serverGrade.scorePercent < 0 ||
    serverGrade.scorePercent > 100
  ) {
    throw new Error('Invalid server grading scorePercent.');
  }

  const recomputedPercent = Math.round(
    (serverGrade.correctCount / serverGrade.totalQuestions) * 100
  );
  if (recomputedPercent !== serverGrade.scorePercent) {
    throw new Error('Server assessment scorePercent does not match server correctCount.');
  }

  if (serverGrade.passScorePercent !== expectedPassScorePercent) {
    throw new Error('Server assessment pass threshold does not match official catalog threshold.');
  }

  const expectedPassed = serverGrade.scorePercent >= expectedPassScorePercent;
  if (serverGrade.passed !== expectedPassed) {
    throw new Error('Server assessment pass state is inconsistent with scorePercent.');
  }

  if (!serverGrade.passed) {
    return {
      passed: false,
      scorePercent: serverGrade.scorePercent,
      eduAwarded: 0,
      preflightOnly: true,
    };
  }

  const att = serverGrade.attestation;
  if (!att || typeof att !== 'object') {
    throw new Error(
      'Passing assessment lacks a server-signed attestation record. Re-submit via /api/academy/submit-assessment.'
    );
  }

  if (att.uid !== uid || att.canonicalActivityId !== expectedCanonicalActivityId) {
    throw new Error('Server attestation ownership or activity identifier does not match caller.');
  }

  if (!att.passed || att.scorePercent !== serverGrade.scorePercent) {
    throw new Error('Server attestation score or pass state mismatch.');
  }

  if (att.passScorePercent !== expectedPassScorePercent) {
    throw new Error('Server attestation pass threshold mismatch.');
  }

  if (att.serverAuthoritativeRewardUnits !== expectedRewardEdu) {
    throw new Error('Server attestation reward units do not match official catalog schedule.');
  }

  if (att.source !== 'server_graded_assessment') {
    throw new Error('Invalid learning attestation source authority.');
  }

  if (typeof att.nonce === 'string' && !/^[0-9a-f]{32,64}$/i.test(att.nonce)) {
    throw new Error('Malformed server attestation nonce.');
  }

  if (typeof att.expiresAt === 'string') {
    const expMs = Date.parse(att.expiresAt);
    const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
    if (!Number.isFinite(expMs) || nowMs > expMs) {
      throw new Error('Server assessment attestation has expired. Please re-submit the assessment.');
    }
  }

  // Format check only (64 hex chars). Real HMAC verification happens exclusively on the server.
  if (
    typeof att.attestationSignature !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(att.attestationSignature)
  ) {
    throw new Error('Missing or malformed server attestation HMAC signature.');
  }

  return {
    passed: true,
    scorePercent: serverGrade.scorePercent,
    eduAwarded: att.serverAuthoritativeRewardUnits,
    preflightOnly: true,
  };
}

// Backwards-compatible alias for existing callers and Phase C.5 tests;
// strictly performs client preflight shape checks (never cryptographic verification).
export const assertValidServerGradedAssessment = validateClientAssessmentShape;
