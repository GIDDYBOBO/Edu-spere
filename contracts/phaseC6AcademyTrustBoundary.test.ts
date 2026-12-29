import assert from 'node:assert/strict';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';
import {
  validateClientAssessmentShape,
  type ServerGradedAssessmentResult,
} from '../src/services/academyAssessmentGuard';
import {
  createInMemoryConsumedNonceStore,
  createInMemoryLearningAttestationStore,
  getActiveLearningAttestationPersistenceMode,
  getVerifiedServerLearningAttestation,
  submitAndAttestLearningAssessment,
  verifyLearningAttestationSignature,
  verifySubmittedLearningAttestation,
  type ServerAttestedLearningRecord,
} from '../server/learningAttestation.ts';
import { getRewardRegistryConfigStatus } from '../server/rewardRegistry.ts';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

async function runPhaseC6Tests(): Promise<void> {
  const results: TestResult[] = [];

  async function testCase(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      results.push({ name, passed: true, details: 'OK' });
    } catch (err) {
      results.push({
        name,
        passed: false,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const course = LEARNING_COURSES.find((c) => c.id === 'course-jamb-mastery')!;
  const quiz = PRACTICE_QUIZZES.find((q) => q.id === 'quiz-quantitative-math')!;
  assert.ok(course && quiz, 'Catalog fixtures must exist');

  const courseCorrectAnswers: Record<string, number> = {};
  for (const q of course.quiz) {
    courseCorrectAnswers[q.id] = q.correctIndex;
  }

  const quizCorrectAnswers: Record<string, number> = {};
  for (const q of quiz.questions) {
    quizCorrectAnswers[q.id] = q.correctIndex;
  }

  // Test 1: Fabricated 64-hex signature passes browser format guard ONLY and is rejected cryptographically on server
  await testCase(
    '1. Fabricated 64-hex signatures bypass format-only check but fail server HMAC verification (403)',
    () => {
      const uid = 'student-c6-forger';
      const now = Date.now();
      const fabricatedAttestation: ServerAttestedLearningRecord = {
        attestationId: `${uid}__course_${course.id}`,
        attestationVersion: 1,
        uid,
        assessmentType: 'course_assessment',
        activityKind: 'course_completion',
        canonicalActivityId: `course:${course.id}`,
        catalogActivityId: course.id,
        title: course.title,
        correctCount: course.quiz.length,
        totalQuestions: course.quiz.length,
        scorePercent: 100,
        passScorePercent: course.passScorePercent,
        passed: true,
        serverAuthoritativeRewardUnits: course.rewardEdu,
        completedLessonsCount: course.lessons.length,
        requiredLessonsCount: course.lessons.length,
        verifiedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 60_000).toISOString(),
        nonce: 'a'.repeat(32),
        source: 'server_graded_assessment',
        attestationSignature: 'deadbeef'.repeat(8), // 64 valid hex chars, NOT signed with server key
        durablePersisted: false,
      };

      const forgedClientResult: ServerGradedAssessmentResult = {
        scorePercent: 100,
        correctCount: course.quiz.length,
        totalQuestions: course.quiz.length,
        passScorePercent: course.passScorePercent,
        passed: true,
        questionResults: {},
        canonicalActivityId: `course:${course.id}`,
        attestation: fabricatedAttestation,
        persistenceMode: 'in_memory_session_only',
      };

      // Demonstrates explicitly why client-side guard is preflight shape validation ONLY
      const preflight = validateClientAssessmentShape({
        serverGrade: forgedClientResult,
        uid,
        expectedCanonicalActivityId: `course:${course.id}`,
        expectedPassScorePercent: course.passScorePercent,
        expectedRewardEdu: course.rewardEdu,
        nowMs: now,
      });
      assert.equal(preflight.preflightOnly, true);

      // Server cryptographic verification MUST reject it
      assert.equal(verifyLearningAttestationSignature(fabricatedAttestation), false);

      const serverVerify = verifySubmittedLearningAttestation({
        record: fabricatedAttestation,
        expectedUid: uid,
        expectedCanonicalActivityId: `course:${course.id}`,
        nowMs: now,
        nonceStore: createInMemoryConsumedNonceStore(),
      });
      assert.equal(serverVerify.ok, false);
      if (!serverVerify.ok) {
        assert.equal(serverVerify.status, 403);
        assert.equal(serverVerify.code, 'invalid_signature');
      }
    }
  );

  // Test 2: Altering ANY signed attestation field invalidates server HMAC verification
  await testCase(
    '2. Altering any signed assessment field (score, reward, count, title, activity, lessons, nonce, expiry) fails HMAC check (403)',
    async () => {
      const store = createInMemoryLearningAttestationStore();
      const now = 1_700_000_000_000;
      const graded = await submitAndAttestLearningAssessment({
        uid: 'student-c6-tamper',
        assessmentType: 'course_assessment',
        activityId: course.id,
        answers: courseCorrectAnswers,
        completedLessonIds: course.lessons.map((l) => l.id),
        store,
        nowMs: now,
        ttlMs: 300_000,
      });
      assert.equal(graded.ok, true);
      if (!graded.ok || !graded.attestation) {
        throw new Error('Expected passing server attestation');
      }

      const base = graded.attestation;
      const mutations: Array<Partial<ServerAttestedLearningRecord>> = [
        { scorePercent: 99 },
        { correctCount: Math.max(0, base.correctCount - 1) },
        { totalQuestions: base.totalQuestions + 1 },
        { serverAuthoritativeRewardUnits: 500 },
        { title: 'Tampered Course Title' },
        { completedLessonsCount: 0 },
        { catalogActivityId: 'course-other' },
        { canonicalActivityId: 'course:course-other' },
        { expiresAt: new Date(now + 9_999_999).toISOString() },
        { nonce: 'f'.repeat(32) },
      ];

      for (const patch of mutations) {
        const mutated: ServerAttestedLearningRecord = { ...base, ...patch };
        assert.equal(
          verifyLearningAttestationSignature(mutated),
          false,
          `Mutated field (${Object.keys(patch).join(',')}) must break HMAC`
        );
        const res = verifySubmittedLearningAttestation({
          record: mutated,
          expectedUid: base.uid,
          nowMs: now + 1000,
          nonceStore: createInMemoryConsumedNonceStore(),
        });
        assert.equal(res.ok, false);
        if (!res.ok) {
          assert.equal(res.status, 403);
          assert.equal(res.code, 'invalid_signature');
        }
      }
    }
  );

  // Test 3: Mismatched user IDs (unmodified replay by Student B OR mutated uid field) are rejected
  await testCase(
    '3. Mismatched user IDs are rejected whether replayed unmodified or with mutated uid (403)',
    async () => {
      const store = createInMemoryLearningAttestationStore();
      const now = 1_700_000_000_000;
      const graded = await submitAndAttestLearningAssessment({
        uid: 'student-A',
        assessmentType: 'practice_quiz',
        activityId: quiz.id,
        answers: quizCorrectAnswers,
        store,
        nowMs: now,
      });
      assert.equal(graded.ok, true);
      if (!graded.ok || !graded.attestation) {
        throw new Error('Expected passing quiz attestation');
      }

      // 3a. Student B submits Student A's genuine attestation untouched
      const crossUserReplay = verifySubmittedLearningAttestation({
        record: graded.attestation,
        expectedUid: 'student-B',
        expectedCanonicalActivityId: `quiz:${quiz.id}`,
        nowMs: now + 1000,
        nonceStore: createInMemoryConsumedNonceStore(),
      });
      assert.equal(crossUserReplay.ok, false);
      if (!crossUserReplay.ok) {
        assert.equal(crossUserReplay.status, 403);
        assert.equal(crossUserReplay.code, 'uid_mismatch');
      }

      // 3b. Student B edits uid inside attestation to match themselves
      const uidMutated = { ...graded.attestation, uid: 'student-B' };
      const mutatedCheck = verifySubmittedLearningAttestation({
        record: uidMutated,
        expectedUid: 'student-B',
        expectedCanonicalActivityId: `quiz:${quiz.id}`,
        nowMs: now + 1000,
        nonceStore: createInMemoryConsumedNonceStore(),
      });
      assert.equal(mutatedCheck.ok, false);
      if (!mutatedCheck.ok) {
        assert.equal(mutatedCheck.status, 403);
        assert.equal(mutatedCheck.code, 'invalid_signature');
      }
    }
  );

  // Test 4: Expired attestations are rejected by verifySubmittedLearningAttestation, getVerifiedServerLearningAttestation, and preflight guard
  await testCase(
    '4. Expired attestations are rejected across verification endpoint helper, claim store lookup, and preflight guard',
    async () => {
      const store = createInMemoryLearningAttestationStore();
      const issuedAt = 1_700_000_000_000;
      const ttlMs = 5_000;
      const graded = await submitAndAttestLearningAssessment({
        uid: 'student-c6-expiry',
        assessmentType: 'practice_quiz',
        activityId: quiz.id,
        answers: quizCorrectAnswers,
        store,
        nowMs: issuedAt,
        ttlMs,
      });
      assert.equal(graded.ok, true);
      if (!graded.ok || !graded.attestation) {
        throw new Error('Expected passing attestation');
      }

      // Inside TTL succeeds
      const nonceStore = createInMemoryConsumedNonceStore();
      const validWithinWindow = verifySubmittedLearningAttestation({
        record: graded.attestation,
        expectedUid: 'student-c6-expiry',
        expectedCanonicalActivityId: `quiz:${quiz.id}`,
        nowMs: issuedAt + 2_000,
        consumeNonce: false,
        nonceStore,
      });
      assert.equal(validWithinWindow.ok, true);

      // Past TTL fails at server verification
      const expiredVerify = verifySubmittedLearningAttestation({
        record: graded.attestation,
        expectedUid: 'student-c6-expiry',
        expectedCanonicalActivityId: `quiz:${quiz.id}`,
        nowMs: issuedAt + ttlMs + 1,
        nonceStore,
      });
      assert.equal(expiredVerify.ok, false);
      if (!expiredVerify.ok) {
        assert.equal(expiredVerify.status, 403);
        assert.equal(expiredVerify.code, 'expired');
      }

      // Past TTL also fails reward registry store proof check
      const expiredProof = await getVerifiedServerLearningAttestation({
        uid: 'student-c6-expiry',
        canonicalActivityId: `quiz:${quiz.id}`,
        requiredPassScorePercent: quiz.passScorePercent,
        store,
        nowMs: issuedAt + ttlMs + 1,
      });
      assert.equal(expiredProof.verified, false);
      assert.match(expiredProof.reason, /expired/i);

      // Client preflight also flags expired attestation cleanly
      assert.throws(
        () =>
          validateClientAssessmentShape({
            serverGrade: {
              scorePercent: graded.scorePercent,
              correctCount: graded.correctCount,
              totalQuestions: graded.totalQuestions,
              passScorePercent: graded.passScorePercent,
              passed: graded.passed,
              questionResults: graded.questionResults,
              canonicalActivityId: graded.canonicalActivityId,
              attestation: graded.attestation,
              persistenceMode: graded.persistenceMode,
            },
            uid: 'student-c6-expiry',
            expectedCanonicalActivityId: `quiz:${quiz.id}`,
            expectedPassScorePercent: quiz.passScorePercent,
            expectedRewardEdu: quiz.rewardEdu,
            nowMs: issuedAt + ttlMs + 1,
          }),
        /expired/i
      );
    }
  );

  // Test 5: Replayed attestations (identical nonce) are blocked with 409; fresh legitimate pass generates new nonce
  await testCase(
    '5. Replayed attestations with identical nonce are blocked (409) while fresh re-submissions receive distinct nonces',
    async () => {
      const store = createInMemoryLearningAttestationStore();
      const nonceStore = createInMemoryConsumedNonceStore();
      const now = 1_700_000_000_000;

      const firstPass = await submitAndAttestLearningAssessment({
        uid: 'student-c6-replay',
        assessmentType: 'course_assessment',
        activityId: course.id,
        answers: courseCorrectAnswers,
        store,
        nowMs: now,
      });
      assert.equal(firstPass.ok, true);
      if (!firstPass.ok || !firstPass.attestation) {
        throw new Error('Expected first pass attestation');
      }

      // First verification consumes the nonce
      const firstVerify = verifySubmittedLearningAttestation({
        record: firstPass.attestation,
        expectedUid: 'student-c6-replay',
        expectedCanonicalActivityId: `course:${course.id}`,
        nowMs: now + 500,
        consumeNonce: true,
        nonceStore,
      });
      assert.equal(firstVerify.ok, true);

      // Replaying the exact same attestation fails with 409 Conflict
      const replayAttempt = verifySubmittedLearningAttestation({
        record: firstPass.attestation,
        expectedUid: 'student-c6-replay',
        expectedCanonicalActivityId: `course:${course.id}`,
        nowMs: now + 1000,
        consumeNonce: true,
        nonceStore,
      });
      assert.equal(replayAttempt.ok, false);
      if (!replayAttempt.ok) {
        assert.equal(replayAttempt.status, 409);
        assert.equal(replayAttempt.code, 'replayed_attestation');
      }

      // Legitimate second retake submission mints a fresh nonce and can verify cleanly once
      const secondPass = await submitAndAttestLearningAssessment({
        uid: 'student-c6-replay',
        assessmentType: 'course_assessment',
        activityId: course.id,
        answers: courseCorrectAnswers,
        store,
        nowMs: now + 2000,
      });
      assert.equal(secondPass.ok, true);
      if (!secondPass.ok || !secondPass.attestation) {
        throw new Error('Expected second pass attestation');
      }
      assert.notEqual(secondPass.attestation.nonce, firstPass.attestation.nonce);

      const secondVerify = verifySubmittedLearningAttestation({
        record: secondPass.attestation,
        expectedUid: 'student-c6-replay',
        expectedCanonicalActivityId: `course:${course.id}`,
        nowMs: now + 2500,
        consumeNonce: true,
        nonceStore,
      });
      assert.equal(secondVerify.ok, true);
    }
  );

  // Test 6: Safe hackathon demo flags and zero secret exposure in status payloads
  await testCase(
    '6. Hackathon safety flags remain disabled and public status exposes no HMAC secrets',
    () => {
      const regStatus = getRewardRegistryConfigStatus();
      assert.equal(regStatus.deployed, false);
      assert.equal(regStatus.issuerArchitecture.liveIssuanceEnabled, false);
      const persistMode = getActiveLearningAttestationPersistenceMode();
      assert.equal(persistMode.persistentEnabled, false);
      assert.equal(persistMode.mode, 'in_memory_session_only');

      const serialized = JSON.stringify({ regStatus, persistMode });
      assert.equal(serialized.includes('EPHEMERAL_ATTESTATION_SECRET'), false);
    }
  );

  let failures = 0;
  for (const r of results) {
    console.log(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.name} — ${r.details}`);
    if (!r.passed) failures += 1;
  }
  console.log(
    `\nPhase C.6 Academy Trust Boundary Summary: ${results.length - failures}/${results.length} tests passed.`
  );
  if (failures > 0) {
    process.exitCode = 1;
  }
}

runPhaseC6Tests().catch((err) => {
  console.error('Phase C.6 test suite failed:', err);
  process.exit(1);
});
