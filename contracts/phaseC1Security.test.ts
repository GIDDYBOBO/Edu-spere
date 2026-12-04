import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import {
  createWalletChallenge,
  verifyWalletChallengeAndConnect,
  getWalletSessionForUid,
  disconnectWalletForUid,
  evmToMeAddress,
} from '../server/meNetwork.ts';
import {
  getRewardRegistryConfigStatus,
  computeStudentUidHash,
  normalizeCanonicalActivityId,
  resolveServerAuthoritativeRewardSpec,
  buildValidatedRewardClaimPreview,
  createInMemoryClaimLockStore,
  coordinateIdempotentRewardClaim,
} from '../server/rewardRegistry.ts';
import {
  createInMemoryLearningAttestationStore,
  submitAndAttestLearningAssessment,
} from '../server/learningAttestation.ts';
import { LEARNING_COURSES } from '../src/data/learningData';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

async function bindEvmWalletForTest(uid: string, wallet: ethers.HDNodeWallet) {
  const chRes = createWalletChallenge({
    uid,
    email: `${uid}@edusphere.test`,
    address: wallet.address,
    walletType: 'evm',
  });
  assert.equal(chRes.ok, true, `Failed to create challenge for ${uid}`);
  const sig = await wallet.signMessage(chRes.challenge.message);
  const verRes = await verifyWalletChallengeAndConnect({
    uid,
    challengeId: chRes.challenge.challengeId,
    signature: sig,
  });
  assert.equal(verRes.ok, true, `Failed to verify wallet challenge for ${uid}`);
  return verRes.session;
}

async function runPhaseC1SecurityTests() {
  const results: TestResult[] = [];

  async function runCase(name: string, fn: () => Promise<string>) {
    try {
      const details = await fn();
      results.push({ name, passed: true, details });
    } catch (err) {
      results.push({
        name,
        passed: false,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Deterministic fetch stub for offline unit verification (restored in finally)
  const originalFetch = globalThis.fetch;
  let mockFirestoreResponse:
    | { status: number; body: Record<string, unknown> }
    | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('firestore.googleapis.com')) {
      const res = mockFirestoreResponse || { status: 404, body: {} };
      return new Response(JSON.stringify(res.body), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('mec.me')) {
      if (url.includes('/blocks/latest')) {
        return new Response(
          JSON.stringify({ block: { header: { height: '999999', chain_id: 'mechain_400-1' } } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/mechain/me/v1/')) {
        return new Response(JSON.stringify({}), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ balances: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const originalProjectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const originalSalt = process.env.REWARD_UID_HASH_SALT;
  process.env.VITE_FIREBASE_PROJECT_ID = 'responsible-equinox-5f38q';

  try {
    await runCase('1. Pre-Deployment Live Issuance Hard Gate & Disabled Flags', async () => {
      const cfg = getRewardRegistryConfigStatus();
      assert.equal(cfg.deployed, false);
      assert.equal(cfg.issuerArchitecture.liveIssuanceEnabled, false);
      assert.equal(cfg.privacyControls.piiStoredOnChain, false);
      assert.equal(cfg.privacyControls.opaqueActivityIdsRequired, true);

      const store = createInMemoryClaimLockStore();
      let submitCalled = false;
      const blocked = await coordinateIdempotentRewardClaim({
        uid: 'uid-gate-check',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => 'not_found',
        submitClaimTx: async () => {
          submitCalled = true;
          return { txHash: '0x00' };
        },
      });
      assert.equal(blocked.ok, false);
      assert.equal(blocked.status, 403);
      assert.equal(submitCalled, false);

      return 'Verified live issuance flag is locked off and production coordinator blocks unapproved execution (HTTP 403)';
    });

    await runCase('2. Simultaneous Duplicate Claim Attempts (Concurrency Race Block)', async () => {
      const uid = 'uid-race-student-1';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWalletForTest(uid, wallet);

      const store = createInMemoryClaimLockStore();
      let txSubmitCount = 0;

      const [attemptA, attemptB] = await Promise.all([
        coordinateIdempotentRewardClaim({
          uid,
          activityKind: 'course_completion',
          activityId: 'course-jamb-mastery',
          activityCompletedVerified: true,
          store,
          allowPreDeploymentSimulation: true,
          onChainClaimExists: async () => false,
          onChainTxStatus: async () => 'successful',
          submitClaimTx: async () => {
            txSubmitCount += 1;
            return { txHash: '0x' + 'aa'.repeat(32) };
          },
        }),
        coordinateIdempotentRewardClaim({
          uid,
          activityKind: 'course_completion',
          activityId: 'course-jamb-mastery',
          activityCompletedVerified: true,
          store,
          allowPreDeploymentSimulation: true,
          onChainClaimExists: async () => false,
          onChainTxStatus: async () => 'successful',
          submitClaimTx: async () => {
            txSubmitCount += 1;
            return { txHash: '0x' + 'bb'.repeat(32) };
          },
        }),
      ]);

      const successes = [attemptA, attemptB].filter((r) => r.ok);
      const conflicts = [attemptA, attemptB].filter((r) => !r.ok && r.status === 409);

      assert.equal(successes.length, 1, 'Expected strictly one concurrent attempt to succeed');
      assert.equal(conflicts.length, 1, 'Expected strictly one concurrent attempt to be blocked (409)');
      assert.equal(txSubmitCount, 1, 'Only 1 transaction broadcast may occur');

      disconnectWalletForUid(uid);
      return 'Strictly 1 concurrent attempt acquired lock & submitted; duplicate sibling rejected with HTTP 409';
    });

    await runCase('3. Pending Transaction Protection & Confirmed Reconciliation', async () => {
      const uid = 'uid-pending-student-2';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWalletForTest(uid, wallet);

      const store = createInMemoryClaimLockStore();
      let txSubmitCount = 0;
      let chainTxState: 'pending' | 'successful' = 'pending';
      const pendingHash = '0x' + 'cc'.repeat(32);

      // Step A: Submit tx while receipt is still pending
      const firstSubmit = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => chainTxState,
        submitClaimTx: async () => {
          txSubmitCount += 1;
          return { txHash: pendingHash };
        },
      });
      assert.equal(firstSubmit.ok, true);
      assert.equal(firstSubmit.status, 202);
      assert.equal(firstSubmit.record.status, 'tx_submitted_pending');
      assert.equal(txSubmitCount, 1);

      // Step B: Retry while tx is STILL pending -> blocked with 409, no second submit
      const retryWhilePending = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => chainTxState,
        submitClaimTx: async () => {
          txSubmitCount += 1;
          return { txHash: '0x' + 'dd'.repeat(32) };
        },
      });
      assert.equal(retryWhilePending.ok, false);
      assert.equal(retryWhilePending.status, 409);
      assert.equal(txSubmitCount, 1);

      // Step C: Chain confirms tx -> next reconciliation marks confirmed without re-broadcasting
      chainTxState = 'successful';
      const reconciled = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => chainTxState,
        submitClaimTx: async () => {
          txSubmitCount += 1;
          return { txHash: '0x' + 'ee'.repeat(32) };
        },
      });
      assert.equal(reconciled.ok, true);
      assert.equal(reconciled.deduplicated, true);
      assert.equal(reconciled.record.status, 'confirmed_successful');
      assert.equal(txSubmitCount, 1);

      // Step D: Post-confirmation attempt blocked permanently
      const afterConfirmed = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async () => {
          txSubmitCount += 1;
          return { txHash: '0x' + 'ff'.repeat(32) };
        },
      });
      assert.equal(afterConfirmed.ok, false);
      assert.equal(afterConfirmed.status, 409);

      disconnectWalletForUid(uid);
      return 'Blocked duplicate submission while pending (409), reconciled confirmed receipt without rebroadcast, and locked confirmed claims';
    });

    await runCase('4. Failed Transaction Handling & Safe Retry Recovery', async () => {
      const uid = 'uid-retry-student-3';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWalletForTest(uid, wallet);

      const store = createInMemoryClaimLockStore();

      // 4a. RPC failure during broadcast marks tx_failed_recoverable
      const failedBroadcast = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => 'not_found',
        submitClaimTx: async () => {
          throw new Error('Simulated RPC nonce underpriced failure');
        },
      });
      assert.equal(failedBroadcast.ok, false);
      assert.equal(failedBroadcast.status, 502);
      assert.equal(failedBroadcast.record?.status, 'tx_failed_recoverable');
      assert.equal(failedBroadcast.record?.attemptCount, 1);

      // 4b. Safe retry increments attemptCount to 2 and confirms
      const retrySuccess = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async () => ({ txHash: '0x' + '12'.repeat(32) }),
      });
      assert.equal(retrySuccess.ok, true);
      assert.equal(retrySuccess.status, 200);
      assert.equal(retrySuccess.record.status, 'confirmed_successful');
      assert.equal(retrySuccess.record.attemptCount, 2);

      disconnectWalletForUid(uid);
      return 'Recovered safely from simulated RPC failure (tx_failed_recoverable -> confirmed_successful, attemptCount=2)';
    });

    await runCase('5. Conflicting Student Accounts on Same Wallet (1-Wallet-1-Account)', async () => {
      const wallet = ethers.Wallet.createRandom();
      const meAddress = evmToMeAddress(wallet.address);

      await bindEvmWalletForTest('uid-owner-a', wallet);

      // Student B tries same address via EVM
      const conflictEvm = createWalletChallenge({
        uid: 'uid-owner-b',
        email: 'b@edusphere.test',
        address: wallet.address,
        walletType: 'evm',
      });
      assert.equal(conflictEvm.ok, false);
      assert.equal(conflictEvm.status, 409);

      // Student B tries derived Bech32 address via Cosmos
      const conflictCosmos = createWalletChallenge({
        uid: 'uid-owner-b',
        email: 'b@edusphere.test',
        address: meAddress,
        walletType: 'cosmos',
      });
      assert.equal(conflictCosmos.ok, false);
      assert.equal(conflictCosmos.status, 409);

      // After A disconnects, B can claim cleanly
      disconnectWalletForUid('uid-owner-a');
      await bindEvmWalletForTest('uid-owner-b', wallet);
      const bSession = await getWalletSessionForUid('uid-owner-b', false);
      assert.equal(bSession?.uid, 'uid-owner-b');

      disconnectWalletForUid('uid-owner-b');
      return 'Enforced cross-format (0x and me1) wallet exclusivity across accounts and clean release on disconnect';
    });

    await runCase('6. Missing & Stale Wallet Sessions Auto-Eviction', async () => {
      const uid = 'uid-stale-student-4';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWalletForTest(uid, wallet);

      // Simulate clock advancing 13 hours (past 12h CHALLENGE_TTL_MS_STALE_SESSION)
      const realNow = Date.now;
      Date.now = () => realNow() + 13 * 60 * 60 * 1000;
      try {
        const staleSession = await getWalletSessionForUid(uid, false);
        assert.equal(staleSession, null, 'Stale >12h wallet session must return null');

        const store = createInMemoryClaimLockStore();
        const blockedStaleClaim = await coordinateIdempotentRewardClaim({
          uid,
          activityKind: 'course_completion',
          activityId: 'course-jamb-mastery',
          activityCompletedVerified: true,
          store,
          allowPreDeploymentSimulation: true,
          onChainClaimExists: async () => false,
          onChainTxStatus: async () => 'successful',
          submitClaimTx: async () => ({ txHash: '0x' + '34'.repeat(32) }),
        });
        assert.equal(blockedStaleClaim.ok, false);
        assert.equal(blockedStaleClaim.status, 409);
      } finally {
        Date.now = realNow;
      }

      // Verify lock was cleanly released after stale eviction so another account is not DoS'd
      const nextChallenge = createWalletChallenge({
        uid: 'uid-fresh-owner',
        email: 'fresh@edusphere.test',
        address: wallet.address,
        walletType: 'evm',
      });
      assert.equal(nextChallenge.ok, true, 'Lock should be released once stale session expires');

      return 'Auto-evicted stale (>12h) wallet session, blocked claim issuance (409), and released exclusivity lock';
    });

    await runCase('7. Cross-Student Spoof & Completion Proof Validation (Firestore REST)', async () => {
      const callerUid = 'uid-caller-real';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWalletForTest(callerUid, wallet);

      // 7a. Another student's completion doc UID inside fields
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: 'uid-other-student-999' },
            courseId: { stringValue: 'course-jamb-mastery' },
            scorePercent: { integerValue: '95' },
          },
        },
      };
      const spoofedUid = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
      });
      assert.equal(spoofedUid.ok, true);
      assert.equal(spoofedUid.claimPreview.activityCompleted, false);

      // 7b. Mismatched courseId
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: callerUid },
            courseId: { stringValue: 'course-other' },
            scorePercent: { integerValue: '95' },
          },
        },
      };
      const wrongCourse = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
      });
      assert.equal(wrongCourse.ok, true);
      assert.equal(wrongCourse.claimPreview.activityCompleted, false);

      // 7c. Failing score below catalog 70% threshold
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: callerUid },
            courseId: { stringValue: 'course-jamb-mastery' },
            scorePercent: { integerValue: '45' },
          },
        },
      };
      const lowScore = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
      });
      assert.equal(lowScore.ok, true);
      assert.equal(lowScore.claimPreview.activityCompleted, false);

      // 7d. Quiz with passed: false
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: callerUid },
            quizId: { stringValue: 'quiz-quantitative-math' },
            scorePercent: { integerValue: '80' },
            passed: { booleanValue: false },
          },
        },
      };
      const quizFailedFlag = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
      });
      assert.equal(quizFailedFlag.ok, true);
      assert.equal(quizFailedFlag.claimPreview.activityCompleted, false);

      // 7e. Legacy client-authored doc alone is NOT trusted; genuine server-attested grading passes
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: callerUid },
            courseId: { stringValue: 'course-jamb-mastery' },
            scorePercent: { integerValue: '88' },
          },
        },
      };
      const attestationStore = createInMemoryLearningAttestationStore();
      const untrustedClientOnly = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        attestationStore,
      });
      assert.equal(untrustedClientOnly.ok, true);
      assert.equal(untrustedClientOnly.claimPreview.activityCompleted, false);
      assert.equal(untrustedClientOnly.claimPreview.proofTrustLevel, 'legacy_unattested_client_record');

      const jambCourse = LEARNING_COURSES.find((c) => c.id === 'course-jamb-mastery')!;
      const validAnswers: Record<string, number> = {};
      for (const q of jambCourse.quiz) validAnswers[q.id] = q.correctIndex;
      await submitAndAttestLearningAssessment({
        uid: callerUid,
        assessmentType: 'course_assessment',
        activityId: 'course-jamb-mastery',
        answers: validAnswers,
        store: attestationStore,
      });

      const validPreview = await buildValidatedRewardClaimPreview({
        uid: callerUid,
        idToken: 'mock-verified-token',
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        attestationStore,
      });
      assert.equal(validPreview.ok, true);
      assert.equal(validPreview.claimPreview.activityCompleted, true);
      assert.equal(validPreview.claimPreview.proofTrustLevel, 'server_attested');
      assert.equal(validPreview.claimPreview.serverAuthoritativeRewardUnits, 60);
      assert.equal(validPreview.issuanceExecuted, false);

      disconnectWalletForUid(callerUid);
      return 'Rejected wrong-UID, mismatched-activityId, below-threshold, failed-flag, and client-only proofs; accepted server-attested proof in preview mode';
    });

    await runCase('8. Privacy-Safe Activity IDs & Correlation-Resistant HMAC UID Hashing', async () => {
      // Reject emails, spaces, path traversal, or mixed PII strings
      assert.equal(normalizeCanonicalActivityId('community_participation', 'student@unilag.edu.ng'), null);
      assert.equal(normalizeCanonicalActivityId('community_participation', 'cohort mentor note'), null);
      assert.equal(normalizeCanonicalActivityId('community_participation', '../etc/passwd'), null);
      assert.equal(normalizeCanonicalActivityId('community_participation', 'community:study_group_1'), 'community:study_group_1');

      const badSpec = resolveServerAuthoritativeRewardSpec({
        activityKind: 'community_participation',
        activityId: 'alice.adebayo@gmail.com',
      });
      assert.equal(badSpec.ok, false);

      // Verify HMAC hash is not vulnerable to public unsalted keccak256 lookup
      process.env.REWARD_UID_HASH_SALT = 'Harbor2026-TestOnly-Minimum32CharSecretSaltValue!';
      const targetUid = 'firebase-public-author-uid-001';
      const hmacHashA = computeStudentUidHash(targetUid);
      const legacyUnsaltedHash = ethers.keccak256(ethers.toUtf8Bytes(`edusphere:uid:${targetUid}`));

      assert.match(hmacHashA, /^0x[0-9a-f]{64}$/);
      assert.notEqual(hmacHashA, legacyUnsaltedHash, 'Must not match guessable unsalted UID hash');
      assert.equal(computeStudentUidHash(targetUid), hmacHashA, 'Must remain deterministic under fixed secret salt');

      process.env.REWARD_UID_HASH_SALT = 'Harbor2026-Rotated-Minimum32CharSecretSaltValue!';
      const hmacHashB = computeStudentUidHash(targetUid);
      assert.notEqual(hmacHashA, hmacHashB, 'Different secret salts must produce unlinkable digests');

      return 'Blocked PII activity slugs and verified HMAC-SHA256 UID hashing defeats unsalted correlation lookups';
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalProjectId === undefined) delete process.env.VITE_FIREBASE_PROJECT_ID;
    else process.env.VITE_FIREBASE_PROJECT_ID = originalProjectId;
    if (originalSalt === undefined) delete process.env.REWARD_UID_HASH_SALT;
    else process.env.REWARD_UID_HASH_SALT = originalSalt;
  }

  console.log('\n=== EduSphere Phase C.1 Backend & Privacy Security Suite ===');
  let failures = 0;
  for (const r of results) {
    console.log(`${r.passed ? '[PASS]' : '[FAIL]'} ${r.name} -> ${r.details}`);
    if (!r.passed) failures += 1;
  }
  console.log(`Summary: ${results.length - failures}/${results.length} security suites passed.\n`);
  if (failures > 0) {
    process.exit(1);
  }
}

runPhaseC1SecurityTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
