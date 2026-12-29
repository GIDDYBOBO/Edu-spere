import assert from 'node:assert/strict';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';
import {
  assertValidServerGradedAssessment,
  type ServerGradedAssessmentResult,
} from '../src/services/academyAssessmentGuard';
import {
  createInMemoryLearningAttestationStore,
  submitAndAttestLearningAssessment,
  verifyLearningAttestationSignature,
} from '../server/learningAttestation.ts';
import {
  buildValidatedRewardClaimPreview,
  getRewardRegistryConfigStatus,
  verifyOnChainRewardClaim,
} from '../server/rewardRegistry.ts';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

async function runTests(): Promise<void> {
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
  const otherCourse = LEARNING_COURSES.find((c) => c.id !== course.id)!;
  const quiz = PRACTICE_QUIZZES.find((q) => q.id === 'quiz-quantitative-math')!;
  assert.ok(course && otherCourse && quiz, 'Catalog fixtures must exist');

  // Test 1: Guard rejects raw numeric score or missing attestation
  await testCase('1. Academy guard rejects raw client numbers and unattested passing results', () => {
    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: 100 as unknown as ServerGradedAssessmentResult,
          uid: 'student-c5-1',
          expectedCanonicalActivityId: `course:${course.id}`,
          expectedPassScorePercent: course.passScorePercent,
          expectedRewardEdu: course.rewardEdu,
        }),
      /object is required/i
    );

    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: {
            scorePercent: 100,
            correctCount: course.quiz.length,
            totalQuestions: course.quiz.length,
            passScorePercent: course.passScorePercent,
            passed: true,
            questionResults: {},
            canonicalActivityId: `course:${course.id}`,
            attestation: null,
            persistenceMode: 'in_memory_session_only',
          },
          uid: 'student-c5-1',
          expectedCanonicalActivityId: `course:${course.id}`,
          expectedPassScorePercent: course.passScorePercent,
          expectedRewardEdu: course.rewardEdu,
        }),
      /server-signed attestation/i
    );
  });

  // Test 2: Genuine server-graded assessment generates signed attestation & passes guard; tampered fails
  await testCase('2. Server-graded assessment passes guard & rejects tampered uid, activity, score, or rewardEdu', async () => {
    const attestationStore = createInMemoryLearningAttestationStore();
    const correctAnswers: Record<string, number> = {};
    for (const q of course.quiz) {
      correctAnswers[q.id] = q.correctIndex;
    }

    const graded = await submitAndAttestLearningAssessment({
      uid: 'student-c5-2',
      assessmentType: 'course_assessment',
      activityId: course.id,
      answers: correctAnswers,
      completedLessonIds: course.lessons.map((l) => l.id),
      store: attestationStore,
    });

    assert.equal(graded.ok, true);
    if (!graded.ok) return;
    assert.equal(graded.passed, true);
    assert.equal(graded.scorePercent, 100);
    assert.ok(graded.attestation, 'Passing assessment must return attestation');
    const attested = graded.attestation;
    assert.equal(verifyLearningAttestationSignature(attested), true);
    for (const q of course.quiz) {
      assert.equal(graded.questionResults[q.id], true);
    }

    const clientGrade: ServerGradedAssessmentResult = {
      scorePercent: graded.scorePercent,
      correctCount: graded.correctCount,
      totalQuestions: graded.totalQuestions,
      passScorePercent: graded.passScorePercent,
      passed: graded.passed,
      questionResults: graded.questionResults,
      canonicalActivityId: graded.canonicalActivityId,
      attestation: attested,
      persistenceMode: graded.persistenceMode,
    };

    const validOut = assertValidServerGradedAssessment({
      serverGrade: clientGrade,
      uid: 'student-c5-2',
      expectedCanonicalActivityId: `course:${course.id}`,
      expectedPassScorePercent: course.passScorePercent,
      expectedRewardEdu: course.rewardEdu,
    });
    assert.equal(validOut.passed, true);
    assert.equal(validOut.eduAwarded, course.rewardEdu);

    // Cross-user replay rejected
    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: clientGrade,
          uid: 'attacker-uid',
          expectedCanonicalActivityId: `course:${course.id}`,
          expectedPassScorePercent: course.passScorePercent,
          expectedRewardEdu: course.rewardEdu,
        }),
      /ownership/i
    );

    // Cross-course replay rejected
    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: clientGrade,
          uid: 'student-c5-2',
          expectedCanonicalActivityId: `course:${otherCourse.id}`,
          expectedPassScorePercent: otherCourse.passScorePercent,
          expectedRewardEdu: otherCourse.rewardEdu,
        }),
      /mismatch/i
    );

    // Forged reward inflation rejected
    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: {
            ...clientGrade,
            attestation: {
              ...attested,
              serverAuthoritativeRewardUnits: 9999,
            },
          },
          uid: 'student-c5-2',
          expectedCanonicalActivityId: `course:${course.id}`,
          expectedPassScorePercent: course.passScorePercent,
          expectedRewardEdu: course.rewardEdu,
        }),
      /reward units/i
    );

    // Malformed signature rejected
    assert.throws(
      () =>
        assertValidServerGradedAssessment({
          serverGrade: {
            ...clientGrade,
            attestation: {
              ...attested,
              attestationSignature: 'not-a-hex-signature',
            },
          },
          uid: 'student-c5-2',
          expectedCanonicalActivityId: `course:${course.id}`,
          expectedPassScorePercent: course.passScorePercent,
          expectedRewardEdu: course.rewardEdu,
        }),
      /signature/i
    );
  });

  // Test 3: Failing server assessment produces 0 EDU & passes guard with passed=false
  await testCase('3. Failing server-graded quiz yields passed=false, eduAwarded=0, and null attestation', async () => {
    const attestationStore = createInMemoryLearningAttestationStore();
    const wrongAnswers: Record<string, number> = {};
    for (const q of quiz.questions) {
      wrongAnswers[q.id] = (q.correctIndex + 1) % q.options.length;
    }

    const graded = await submitAndAttestLearningAssessment({
      uid: 'student-c5-3',
      assessmentType: 'practice_quiz',
      activityId: quiz.id,
      answers: wrongAnswers,
      store: attestationStore,
    });

    assert.equal(graded.ok, true);
    if (!graded.ok) return;
    assert.equal(graded.passed, false);
    assert.equal(graded.scorePercent, 0);
    assert.equal(graded.attestation, null);

    const validated = assertValidServerGradedAssessment({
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
      uid: 'student-c5-3',
      expectedCanonicalActivityId: `quiz:${quiz.id}`,
      expectedPassScorePercent: quiz.passScorePercent,
      expectedRewardEdu: quiz.rewardEdu,
    });
    assert.equal(validated.passed, false);
    assert.equal(validated.eduAwarded, 0);
  });

  // Test 4: Reward registry readiness status, claim preview, and verify-claim pre-deployment honesty
  await testCase('4. Reward registry readiness, validated claim preview, and verify-claim stay non-deployed & non-issuing', async () => {
    const status = getRewardRegistryConfigStatus();
    assert.equal(status.compiled, true);
    assert.equal(status.deployed, false);
    assert.equal(status.contractAddress, null);
    assert.equal(status.targetNetwork.cosmosChainId, 'mechain_400-1');
    assert.equal(status.targetNetwork.evmChainId, 400);
    assert.equal(status.issuerArchitecture.liveIssuanceEnabled, false);
    assert.ok(status.issuerArchitecture.blockingReasons.length >= 4);

    const attestationStore = createInMemoryLearningAttestationStore();
    const quizAnswers: Record<string, number> = {};
    for (const q of quiz.questions) {
      quizAnswers[q.id] = q.correctIndex;
    }
    await submitAndAttestLearningAssessment({
      uid: 'student-c5-4',
      assessmentType: 'practice_quiz',
      activityId: quiz.id,
      answers: quizAnswers,
      store: attestationStore,
    });

    const preview = await buildValidatedRewardClaimPreview({
      uid: 'student-c5-4',
      idToken: '',
      activityKind: 'quiz_completion',
      activityId: quiz.id,
      attestationStore,
    });
    assert.equal(preview.ok, true);
    if (!preview.ok) return;
    assert.equal(preview.issuanceExecuted, false);
    assert.equal(preview.liveIssuanceAllowed, false);
    assert.equal(preview.claimPreview.activityCompleted, true);
    assert.equal(preview.claimPreview.proofTrustLevel, 'server_attested');
    assert.equal(preview.claimPreview.serverAuthoritativeRewardUnits, quiz.rewardEdu);
    assert.match(preview.claimPreview.claimId, /^0x[0-9a-f]{64}$/i);

    const verify = await verifyOnChainRewardClaim(preview.claimPreview.claimId);
    assert.equal(verify.ok, true);
    assert.equal(verify.deployed, false);
    assert.equal(verify.verified, false);
    assert.equal(verify.status, 'contract_not_deployed');
  });

  let failures = 0;
  for (const r of results) {
    console.log(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.name} — ${r.details}`);
    if (!r.passed) failures += 1;
  }
  console.log(
    `\nPhase C.5 Academy & Reward Readiness Summary: ${results.length - failures}/${results.length} tests passed.`
  );
  if (failures > 0) {
    process.exitCode = 1;
  }
}

runTests().catch((err) => {
  console.error('Phase C.5 test suite failed:', err);
  process.exit(1);
});
