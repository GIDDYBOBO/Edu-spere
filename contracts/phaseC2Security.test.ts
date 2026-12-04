import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { ethers } from 'ethers';
import {
  createWalletChallenge,
  verifyWalletChallengeAndConnect,
  disconnectWalletForUid,
} from '../server/meNetwork.ts';
import {
  createInMemoryLearningAttestationStore,
  submitAndAttestLearningAssessment,
  verifyLearningAttestationSignature,
  getVerifiedServerLearningAttestation,
} from '../server/learningAttestation.ts';
import {
  computeDeterministicClaimId,
  computeVersionedStudentUidHash,
  resolveCandidateStudentIdentityHashes,
  buildValidatedRewardClaimPreview,
  createTransactionalClaimLockStore,
  createInMemoryTransactionalBackend,
  coordinateIdempotentRewardClaim,
  type TransactionalDocBackend,
} from '../server/rewardRegistry.ts';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

async function bindEvmWallet(uid: string, wallet: ethers.HDNodeWallet) {
  const ch = createWalletChallenge({
    uid,
    email: `${uid}@edusphere.test`,
    address: wallet.address,
    walletType: 'evm',
  });
  assert.equal(ch.ok, true, `Failed challenge for ${uid}`);
  const sig = await wallet.signMessage(ch.challenge.message);
  const res = await verifyWalletChallengeAndConnect({
    uid,
    challengeId: ch.challenge.challengeId,
    signature: sig,
  });
  assert.equal(res.ok, true, `Failed wallet bind for ${uid}`);
  return res.session;
}

/**
 * Simulates a shared multi-instance transactional Firestore backend with real async yield
 * between reads and optimistic CAS commit checks so two separate server instances racing
 * on the same lockKey trigger genuine concurrency contention / CAS conflict resolution.
 */
function createSharedMultiInstanceTransactionalBackend(opts?: {
  throwOnConfirmOnce?: boolean;
  simulateCasConflictFirstRace?: boolean;
}): TransactionalDocBackend & {
  setThrowOnNextSetError: (targetCollection: string, errMsg: string) => void;
} {
  const dbMap = new Map<string, { version: number; data: Record<string, unknown> }>();
  let mutex = Promise.resolve();
  let injectedSetCollection: string | null = null;
  let injectedSetError: string | null = null;
  let raceCounter = 0;

  return {
    setThrowOnNextSetError(targetCollection: string, errMsg: string) {
      injectedSetCollection = targetCollection;
      injectedSetError = errMsg;
    },
    async runAtomic<T>(
      fn: (tx: {
        get: (collection: string, docId: string) => Promise<Record<string, unknown> | null>;
        set: (collection: string, docId: string, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const myCall = ++raceCounter;
      const runAttempt = async (): Promise<T> => {
        const readVersions = new Map<string, number>();
        const stagedWrites = new Map<string, Record<string, unknown>>();

        const txHandle = {
          async get(collection: string, docId: string) {
            const key = `${collection}/${docId}`;
            if (stagedWrites.has(key)) {
              return structuredClone(stagedWrites.get(key)!);
            }
            // Yield microtask to force overlapping reads between concurrent callers
            await new Promise((r) => setTimeout(r, opts?.simulateCasConflictFirstRace && myCall === 1 ? 15 : 2));
            const cur = dbMap.get(key);
            readVersions.set(key, cur ? cur.version : 0);
            return cur ? structuredClone(cur.data) : null;
          },
          set(collection: string, docId: string, data: Record<string, unknown>) {
            if (injectedSetCollection === collection && injectedSetError) {
              const msg = injectedSetError;
              injectedSetCollection = null;
              injectedSetError = null;
              throw new Error(msg);
            }
            stagedWrites.set(`${collection}/${docId}`, structuredClone(data));
          },
        };

        const out = await fn(txHandle);

        // Serialized CAS commit check matching Firestore optimistic concurrency control
        let release!: () => void;
        const prev = mutex;
        mutex = new Promise<void>((res) => {
          release = res;
        });
        await prev;

        try {
          if (stagedWrites.size > 0) {
            for (const [k, expectedVer] of readVersions.entries()) {
              const liveVer = dbMap.get(k)?.version ?? 0;
              if (liveVer !== expectedVer) {
                throw new Error('ABORTED: Firestore transaction contention (CAS retry required)');
              }
            }
            for (const [k, v] of stagedWrites.entries()) {
              const prevVer = dbMap.get(k)?.version ?? 0;
              dbMap.set(k, { version: prevVer + 1, data: v });
            }
          }
          return out;
        } finally {
          release();
        }
      };

      // Automatic bounded transaction retry (up to 3 attempts, identical to Firestore SDK)
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          return await runAttempt();
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.startsWith('ABORTED:') && attempt < 3) {
            continue;
          }
          throw err;
        }
      }
      throw new Error('Transaction exhausted retries.');
    },
  };
}

async function runPhaseC2Tests() {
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

  const originalFetch = globalThis.fetch;
  let mockFirestoreResponse: { status: number; body: Record<string, unknown> } | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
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
        return new Response(JSON.stringify({}), { status: 404 });
      }
      return new Response(JSON.stringify({ balances: [] }), { status: 200 });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const savedEnv = { ...process.env };
  process.env.VITE_FIREBASE_PROJECT_ID = 'responsible-equinox-5f38q';
  process.env.REWARD_UID_HASH_ACTIVE_VERSION = 'v1';
  process.env.REWARD_UID_HASH_SALT_V1 = 'Harbor2026-PhaseC2-TestSecret-V1-Minimum32Chars!';
  process.env.LEARNING_ATTESTATION_SECRET = 'Harbor2026-PhaseC2-AttestationSecret-Min32Chars!';

  try {
    await runCase('1. Stable Student Hashes & Claim IDs Across Simulated Restarts', async () => {
      const uid = 'uid-restart-consistency-check';
      const activityId = 'course:course-jamb-mastery';

      const script = `
        import { computeVersionedStudentUidHash, computeDeterministicClaimId } from './server/rewardRegistry.ts';
        const d = computeVersionedStudentUidHash(${JSON.stringify(uid)});
        const c = computeDeterministicClaimId(d.studentUidHash, ${JSON.stringify(activityId)});
        console.log(JSON.stringify({ identityVersion: d.identityVersion, studentUidHash: d.studentUidHash, claimId: c, durable: d.isDurableSecret }));
      `;

      const runChild = () =>
        JSON.parse(
          execFileSync('npx', ['tsx', '-e', script], {
            cwd: process.cwd(),
            env: {
              ...process.env,
              REWARD_UID_HASH_ACTIVE_VERSION: 'v1',
              REWARD_UID_HASH_SALT_V1: 'Harbor2026-PhaseC2-TestSecret-V1-Minimum32Chars!',
            },
            encoding: 'utf8',
          }).trim()
        ) as {
          identityVersion: string;
          studentUidHash: string;
          claimId: string;
          durable: boolean;
        };

      const processOne = runChild();
      const processTwo = runChild();

      assert.equal(processOne.durable, true);
      assert.equal(processOne.identityVersion, 'v1');
      assert.equal(processOne.studentUidHash, processTwo.studentUidHash);
      assert.equal(processOne.claimId, processTwo.claimId);

      // Confirm preview-only mode WITHOUT durable salt flags isDurableSecret=false across restarts
      const noSaltRun = JSON.parse(
        execFileSync('npx', ['tsx', '-e', script], {
          cwd: process.cwd(),
          env: {
            ...process.env,
            REWARD_UID_HASH_SALT: '',
            REWARD_UID_HASH_SALT_V1: '',
          },
          encoding: 'utf8',
        }).trim()
      ) as { durable: boolean };
      assert.equal(noSaltRun.durable, false);

      return `Two independent Node/tsx restarts produced identical v1 studentUidHash (${processOne.studentUidHash.slice(0, 14)}...) and claimId`;
    });

    await runCase('2. Salt-Version Rotation (v1 -> v2) & Duplicate/Verification Preservation', async () => {
      const uid = 'uid-salt-rotation-student';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWallet(uid, wallet);

      const v1Digest = computeVersionedStudentUidHash(uid, 'v1');
      const v1ClaimId = computeDeterministicClaimId(
        v1Digest.studentUidHash,
        'course:course-jamb-mastery'
      );

      // Rotate active version to v2 while retaining REWARD_UID_HASH_SALT_V1 read-only
      process.env.REWARD_UID_HASH_ACTIVE_VERSION = 'v2';
      process.env.REWARD_UID_HASH_SALT_V2 = 'Harbor2026-PhaseC2-RotatedSecret-V2-Minimum32!';

      const v2Digest = computeVersionedStudentUidHash(uid);
      assert.equal(v2Digest.identityVersion, 'v2');
      assert.notEqual(v2Digest.studentUidHash, v1Digest.studentUidHash);

      const candidates = resolveCandidateStudentIdentityHashes(uid);
      const versions = candidates.map((c) => c.identityVersion);
      assert.equal(versions.includes('v2'), true);
      assert.equal(versions.includes('v1'), true);

      // Attempting to claim under v2 when v1 already claimed on-chain must be BLOCKED (409)
      const attestationStore = createInMemoryLearningAttestationStore();
      const course = LEARNING_COURSES.find((c) => c.id === 'course-jamb-mastery')!;
      const perfectAnswers: Record<string, number> = {};
      for (const q of course.quiz) perfectAnswers[q.id] = q.correctIndex;
      await submitAndAttestLearningAssessment({
        uid,
        assessmentType: 'course_assessment',
        activityId: course.id,
        answers: perfectAnswers,
        store: attestationStore,
      });

      const store = createTransactionalClaimLockStore(createInMemoryTransactionalBackend());
      let submittedSecond = false;
      const blockedRotationClaim = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        attestationStore,
        requireServerAttestation: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async (cid) => cid.toLowerCase() === v1ClaimId.toLowerCase(),
        onChainStudentActivityClaimed: async (hash) =>
          hash.toLowerCase() === v1Digest.studentUidHash.toLowerCase(),
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async () => {
          submittedSecond = true;
          return { txHash: '0x' + '99'.repeat(32) };
        },
      });

      assert.equal(blockedRotationClaim.ok, false);
      assert.equal(blockedRotationClaim.status, 409);
      assert.equal(submittedSecond, false);

      // Restore v1 for subsequent tests
      process.env.REWARD_UID_HASH_ACTIVE_VERSION = 'v1';
      delete process.env.REWARD_UID_HASH_SALT_V2;
      disconnectWalletForUid(uid);

      return 'Verified v1->v2 changes digest cleanly while retained v1 secret detects & blocks duplicate on-chain claims (409)';
    });

    await runCase('3. Duplicate Claims Across Different Wallets Blocked', async () => {
      const uid = 'uid-wallet-switcher';
      const walletA = ethers.Wallet.createRandom();
      const walletB = ethers.Wallet.createRandom();

      const sharedBackend = createInMemoryTransactionalBackend();
      const store = createTransactionalClaimLockStore(sharedBackend);
      const onChainClaims = new Set<string>();
      const onChainStudentActivities = new Set<string>();

      // Student binds Wallet A and claims course
      await bindEvmWallet(uid, walletA);
      const firstClaim = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async (cid) => onChainClaims.has(cid.toLowerCase()),
        onChainStudentActivityClaimed: async (h, a) =>
          onChainStudentActivities.has(`${h.toLowerCase()}:${a}`),
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async ({ claimId, studentUidHash, canonicalActivityId }) => {
          onChainClaims.add(claimId.toLowerCase());
          onChainStudentActivities.add(`${studentUidHash.toLowerCase()}:${canonicalActivityId}`);
          return { txHash: '0x' + 'a1'.repeat(32) };
        },
      });
      assert.equal(firstClaim.ok, true);
      assert.equal(firstClaim.status, 200);

      // Student switches to completely different Wallet B
      disconnectWalletForUid(uid);
      await bindEvmWallet(uid, walletB);

      let mintedSecond = false;
      const secondWalletAttempt = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async (cid) => onChainClaims.has(cid.toLowerCase()),
        onChainStudentActivityClaimed: async (h, a) =>
          onChainStudentActivities.has(`${h.toLowerCase()}:${a}`),
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async () => {
          mintedSecond = true;
          return { txHash: '0x' + 'b2'.repeat(32) };
        },
      });

      assert.equal(secondWalletAttempt.ok, false);
      assert.equal(secondWalletAttempt.status, 409);
      assert.equal(mintedSecond, false);

      disconnectWalletForUid(uid);
      return 'Switching from Wallet A to Wallet B produced same studentUidHash/claimId and failed with HTTP 409';
    });

    await runCase('4 & 5. Multi-Instance Concurrent Claims & Transactional CAS Conflict Handling', async () => {
      const uid = 'uid-multi-instance-race';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWallet(uid, wallet);

      const distributedDb = createSharedMultiInstanceTransactionalBackend({
        simulateCasConflictFirstRace: true,
      });
      // Two independent server lock-store instances pointing at the same shared transactional DB
      const instanceOneStore = createTransactionalClaimLockStore(distributedDb);
      const instanceTwoStore = createTransactionalClaimLockStore(distributedDb);

      let submitCount = 0;
      const [resOne, resTwo] = await Promise.all([
        coordinateIdempotentRewardClaim({
          uid,
          activityKind: 'quiz_completion',
          activityId: 'quiz-quantitative-math',
          activityCompletedVerified: true,
          store: instanceOneStore,
          allowPreDeploymentSimulation: true,
          onChainClaimExists: async () => false,
          onChainTxStatus: async () => 'successful',
          submitClaimTx: async () => {
            submitCount += 1;
            return { txHash: '0x' + 'c3'.repeat(32) };
          },
        }),
        coordinateIdempotentRewardClaim({
          uid,
          activityKind: 'quiz_completion',
          activityId: 'quiz-quantitative-math',
          activityCompletedVerified: true,
          store: instanceTwoStore,
          allowPreDeploymentSimulation: true,
          onChainClaimExists: async () => false,
          onChainTxStatus: async () => 'successful',
          submitClaimTx: async () => {
            submitCount += 1;
            return { txHash: '0x' + 'd4'.repeat(32) };
          },
        }),
      ]);

      const winners = [resOne, resTwo].filter((r) => r.ok);
      const losers = [resOne, resTwo].filter((r) => !r.ok && r.status === 409);
      assert.equal(winners.length, 1, 'Strictly one server instance may acquire atomic claim lock');
      assert.equal(losers.length, 1, 'Competing instance must be rejected (409) after CAS conflict/lock check');
      assert.equal(submitCount, 1);

      disconnectWalletForUid(uid);
      return 'Resolved simulated Firestore CAS conflict across two independent lock-store instances with strictly 1 broadcast';
    });

    await runCase('6 & 7. Server-Side Quiz Grading & Forged Completion Record Rejection', async () => {
      const uid = 'uid-grading-security';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWallet(uid, wallet);

      const attestationStore = createInMemoryLearningAttestationStore();
      const quiz = PRACTICE_QUIZZES.find((q) => q.id === 'quiz-quantitative-math')!;

      // 6a. Submit wrong answers (simulating browser spoofing 100% while sending wrong options)
      const wrongAnswers: Record<string, number> = {};
      quiz.questions.forEach((q) => {
        wrongAnswers[q.id] = (q.correctIndex + 1) % q.options.length;
      });

      const failedGrade = await submitAndAttestLearningAssessment({
        uid,
        assessmentType: 'practice_quiz',
        activityId: quiz.id,
        answers: wrongAnswers,
        store: attestationStore,
      });
      assert.equal(failedGrade.ok, true);
      if (!failedGrade.ok) throw new Error('Expected failed grade object');
      assert.equal(failedGrade.scorePercent, 0);
      assert.equal(failedGrade.passed, false);
      assert.equal(failedGrade.attestation, null);

      // 7a. Client-created Firestore doc WITHOUT server attestation must NOT count as valid completion proof
      mockFirestoreResponse = {
        status: 200,
        body: {
          fields: {
            uid: { stringValue: uid },
            quizId: { stringValue: quiz.id },
            scorePercent: { integerValue: '100' },
            passed: { booleanValue: true },
          },
        },
      };

      const previewWithClientDocOnly = await buildValidatedRewardClaimPreview({
        uid,
        idToken: 'mock-id-token',
        activityKind: 'quiz_completion',
        activityId: quiz.id,
        attestationStore,
      });
      assert.equal(previewWithClientDocOnly.ok, true);
      if (!previewWithClientDocOnly.ok) throw new Error('Expected preview');
      assert.equal(previewWithClientDocOnly.claimPreview.activityCompleted, false);
      assert.equal(
        previewWithClientDocOnly.claimPreview.proofTrustLevel,
        'legacy_unattested_client_record'
      );

      // 6b. Submit 3/5 correct answers (60% >= 60% pass mark) -> Server issues HMAC attestation
      const passingAnswers: Record<string, number> = {};
      quiz.questions.forEach((q, idx) => {
        passingAnswers[q.id] = idx < 3 ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
      });
      const passingGrade = await submitAndAttestLearningAssessment({
        uid,
        assessmentType: 'practice_quiz',
        activityId: quiz.id,
        answers: passingAnswers,
        store: attestationStore,
      });
      assert.equal(passingGrade.ok, true);
      if (!passingGrade.ok || !passingGrade.attestation) throw new Error('Expected attestation');
      assert.equal(passingGrade.scorePercent, 60);
      assert.equal(passingGrade.passed, true);
      assert.equal(verifyLearningAttestationSignature(passingGrade.attestation), true);

      // 7b. Tampering with attested scorePercent breaks HMAC verification
      const tampered = { ...passingGrade.attestation, scorePercent: 100 };
      assert.equal(verifyLearningAttestationSignature(tampered), false);

      // Genuine attestation satisfies both validate-claim-preview and coordinator
      const verifiedPreview = await buildValidatedRewardClaimPreview({
        uid,
        idToken: 'mock-id-token',
        activityKind: 'quiz_completion',
        activityId: quiz.id,
        attestationStore,
      });
      assert.equal(verifiedPreview.ok, true);
      if (!verifiedPreview.ok) throw new Error('Expected verified preview');
      assert.equal(verifiedPreview.claimPreview.activityCompleted, true);
      assert.equal(verifiedPreview.claimPreview.proofTrustLevel, 'server_attested');
      assert.equal(verifiedPreview.claimPreview.serverAuthoritativeRewardUnits, quiz.rewardEdu);

      // Check tampered attestation in direct verification
      const tamperedStore = createInMemoryLearningAttestationStore();
      await tamperedStore.savePassedAttestation(tampered);
      const tamperedCheck = await getVerifiedServerLearningAttestation({
        uid,
        canonicalActivityId: `quiz:${quiz.id}`,
        requiredPassScorePercent: quiz.passScorePercent,
        store: tamperedStore,
      });
      assert.equal(tamperedCheck.verified, false);

      disconnectWalletForUid(uid);
      return 'Server graded 0% & 60% accurately, rejected forged/legacy client Firestore docs, and rejected HMAC-tampered attestations';
    });

    await runCase('8. Tx Confirmation Followed by DB Failure Never Double-Mints', async () => {
      const uid = 'uid-db-fail-after-confirm';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWallet(uid, wallet);

      const backend = createSharedMultiInstanceTransactionalBackend();
      const store = createTransactionalClaimLockStore(backend);

      // Simulate: markTxSubmitted works, tx confirms on-chain, THEN DB write in markTxConfirmed throws!
      const mintedClaims = new Set<string>();
      let submitCount = 0;

      // Intercept markTxConfirmed only once
      const faultyConfirmStore: typeof store = {
        ...store,
        async markTxConfirmed(lockKey, txHash) {
          throw new Error('Simulated Firestore write outage during markTxConfirmed');
        },
      };

      const firstAttempt = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store: faultyConfirmStore,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async (cid) => mintedClaims.has(cid.toLowerCase()),
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async ({ claimId }) => {
          submitCount += 1;
          mintedClaims.add(claimId.toLowerCase());
          return { txHash: '0x' + 'e5'.repeat(32) };
        },
      });

      assert.equal(firstAttempt.ok, false);
      assert.equal(firstAttempt.status, 503);
      assert.equal(firstAttempt.onChainConfirmed, true);
      assert.equal(firstAttempt.dbSyncPending, true);
      assert.equal(submitCount, 1);

      // Verify lock was NEVER overwritten with tx_failed_recoverable
      const persistedLock = await store.getLock(`${uid}__course:course-jamb-mastery`);
      assert.equal(persistedLock?.status, 'tx_submitted_pending');
      assert.equal(persistedLock?.txHash, '0x' + 'e5'.repeat(32));

      // Retry after DB recovers -> must reconcile via on-chain state cleanly WITHOUT re-broadcasting
      const healedAttempt = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async (cid) => mintedClaims.has(cid.toLowerCase()),
        onChainTxStatus: async () => 'successful',
        submitClaimTx: async () => {
          submitCount += 1;
          return { txHash: '0x' + 'f6'.repeat(32) };
        },
      });

      assert.equal(healedAttempt.ok, true);
      assert.equal(healedAttempt.deduplicated, true);
      assert.equal(healedAttempt.record.status, 'confirmed_successful');
      assert.equal(submitCount, 1, 'Second reward MUST NEVER be issued when DB update failed after confirmation');

      disconnectWalletForUid(uid);
      return 'Preserved tx_submitted_pending on post-confirm DB failure (503) and healed via chain state on retry with submitCount=1';
    });

    await runCase('9. Crash Before Saving TxHash, Issuer Revocation & RPC Recovery', async () => {
      const uid = 'uid-crash-recovery';
      const wallet = ethers.Wallet.createRandom();
      await bindEvmWallet(uid, wallet);

      // 9a. Simulate crash during submitClaimTx after broadcast actually mined on-chain
      const backend = createInMemoryTransactionalBackend();
      const crashedStoreInstance = createTransactionalClaimLockStore(backend);
      const mintedClaims = new Set<string>();
      const activeDigest = computeVersionedStudentUidHash(uid);
      const expectedClaimId = computeDeterministicClaimId(
        activeDigest.studentUidHash,
        'quiz:quiz-quantitative-math'
      );

      // Pre-seed lock as if Server 1 acquired lock at t=0, sent raw tx, and crashed before saving txHash
      await crashedStoreInstance.acquireLock({
        lockKey: `${uid}__quiz:quiz-quantitative-math`,
        claimId: expectedClaimId,
        uid,
        identityVersion: activeDigest.identityVersion,
        studentUidHash: activeDigest.studentUidHash,
        canonicalActivityId: 'quiz:quiz-quantitative-math',
        recipientEvmAddress: wallet.address,
        rewardUnits: 35,
        leaseTtlMs: 1000,
        nowMs: 1_000_000,
      });
      mintedClaims.add(expectedClaimId.toLowerCase());

      // Restarted Server 2 runs after lease expired (now = 1_005_000) -> reconciles from chain without resubmitting!
      const restartedStoreInstance = createTransactionalClaimLockStore(backend);
      let restartBroadcastCount = 0;
      const recovered = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'quiz_completion',
        activityId: 'quiz-quantitative-math',
        activityCompletedVerified: true,
        store: restartedStoreInstance,
        allowPreDeploymentSimulation: true,
        nowMs: () => 1_005_000,
        onChainClaimExists: async (cid) => mintedClaims.has(cid.toLowerCase()),
        onChainTxStatus: async () => 'not_found',
        submitClaimTx: async () => {
          restartBroadcastCount += 1;
          return { txHash: '0x' + '11'.repeat(32) };
        },
      });
      assert.equal(recovered.ok, true);
      assert.equal(recovered.deduplicated, true);
      assert.equal(recovered.record.status, 'confirmed_successful');
      assert.equal(restartBroadcastCount, 0);

      // 9b. Revoked issuer key pre-flight blocks gracefully without corrupting state
      const revokedBlocked = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store: restartedStoreInstance,
        allowPreDeploymentSimulation: true,
        isIssuerAuthorized: async () => false,
        onChainClaimExists: async () => false,
        onChainTxStatus: async () => 'not_found',
        submitClaimTx: async () => ({ txHash: '0x' + '22'.repeat(32) }),
      });
      assert.equal(revokedBlocked.ok, false);
      assert.equal(revokedBlocked.status, 503);
      assert.equal(revokedBlocked.recoveryAction, 'issuer_key_revoked_rotate_signer');

      // 9c. Unavailable RPC blocks gracefully without double-issuing
      const rpcBlocked = await coordinateIdempotentRewardClaim({
        uid,
        activityKind: 'course_completion',
        activityId: 'course-jamb-mastery',
        activityCompletedVerified: true,
        store: restartedStoreInstance,
        allowPreDeploymentSimulation: true,
        onChainClaimExists: async () => {
          throw new Error('ECONNREFUSED Meta Earth EVM RPC');
        },
        onChainTxStatus: async () => 'not_found',
        submitClaimTx: async () => ({ txHash: '0x' + '33'.repeat(32) }),
      });
      assert.equal(rpcBlocked.ok, false);
      assert.equal(rpcBlocked.status, 503);
      assert.equal(rpcBlocked.recoveryAction, 'retry_later_rpc_unavailable');

      disconnectWalletForUid(uid);
      return 'Recovered pre-save-hash crash cleanly via on-chain reconciliation (0 extra broadcasts) + handled revoked issuer and RPC outage (503)';
    });
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  }

  console.log('\n=== EduSphere Phase C.2 Durable Security & Server-Attestation Suite ===');
  let failures = 0;
  for (const r of results) {
    console.log(`${r.passed ? '[PASS]' : '[FAIL]'} ${r.name} -> ${r.details}`);
    if (!r.passed) failures += 1;
  }
  console.log(`Summary: ${results.length - failures}/${results.length} Phase C.2 suites passed.\n`);
  if (failures > 0) {
    process.exit(1);
  }
}

runPhaseC2Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
