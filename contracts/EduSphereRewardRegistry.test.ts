import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import { createVM, runTx } from '@ethereumjs/vm';
import { Common, Hardfork, Mainnet } from '@ethereumjs/common';
import { createLegacyTx } from '@ethereumjs/tx';
import { Account, createAddressFromString, hexToBytes } from '@ethereumjs/util';
import { compileEduSphereRewardRegistry } from './compile.ts';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
}

const RewardCategory = {
  CourseCompletion: 0,
  QuizCompletion: 1,
  VerifiedLearningContribution: 2,
  EducationalResourceContribution: 3,
  CommunityParticipation: 4,
  AcademicAchievement: 5,
} as const;

async function setupHarness() {
  const artifact = compileEduSphereRewardRegistry(true);
  const iface = new ethers.Interface(artifact.abi);
  const common = new Common({ chain: Mainnet, hardfork: Hardfork.London });
  const vm = await createVM({ common });

  const deployer = ethers.Wallet.createRandom();
  const ownerWallet = ethers.Wallet.createRandom();
  const issuerWallet = ethers.Wallet.createRandom();
  const backupIssuerWallet = ethers.Wallet.createRandom();
  const student1 = ethers.Wallet.createRandom();
  const student2 = ethers.Wallet.createRandom();
  const attacker = ethers.Wallet.createRandom();

  const nonces = new Map<string, bigint>();
  const accounts = [
    deployer,
    ownerWallet,
    issuerWallet,
    backupIssuerWallet,
    student1,
    student2,
    attacker,
  ];
  for (const w of accounts) {
    await vm.stateManager.putAccount(
      createAddressFromString(w.address),
      new Account(0n, 100_000_000_000_000_000_000n)
    );
    nonces.set(w.address.toLowerCase(), 0n);
  }

  let currentBlockTimestamp = BigInt(Math.floor(Date.now() / 1000));

  async function sendTx(
    signer: ethers.HDNodeWallet,
    to: string | undefined,
    data: string
  ) {
    const key = signer.address.toLowerCase();
    const nonce = nonces.get(key) ?? 0n;
    const rawTx = createLegacyTx(
      {
        nonce,
        gasPrice: 1_000_000_000n,
        gasLimit: 3_000_000n,
        to: to ? createAddressFromString(to) : undefined,
        value: 0n,
        data: hexToBytes(data as `0x${string}`),
      },
      { common }
    );
    const signed = rawTx.sign(hexToBytes(signer.privateKey as `0x${string}`));
    nonces.set(key, nonce + 1n);

    currentBlockTimestamp += 5n;
    const block = {
      common,
      header: {
        number: 1n,
        timestamp: currentBlockTimestamp,
        gasLimit: 30_000_000n,
        baseFeePerGas: 1_000_000_000n,
        coinbase: createAddressFromString(deployer.address),
      },
    } as any;

    return runTx(vm, { tx: signed, block });
  }

  async function callView(
    contractAddress: string,
    fnName: string,
    args: unknown[] = []
  ) {
    const callData = iface.encodeFunctionData(fnName, args);
    const res = await vm.evm.runCall({
      to: createAddressFromString(contractAddress),
      caller: createAddressFromString(student1.address),
      data: hexToBytes(callData as `0x${string}`),
      gasLimit: 1_000_000n,
    });
    assert.equal(
      res.execResult.exceptionError,
      undefined,
      `View call ${fnName} reverted unexpectedly`
    );
    return iface.decodeFunctionResult(fnName, res.execResult.returnValue);
  }

  function decodeRevertErrorName(execResult: any): string {
    const returnBytes = execResult?.returnValue as Uint8Array | undefined;
    if (returnBytes && returnBytes.length >= 4) {
      const hex = ethers.hexlify(returnBytes);
      const parsed = iface.parseError(hex);
      if (parsed) return parsed.name;
    }
    return execResult?.exceptionError?.error || 'unknown_revert';
  }

  // Deploy contract with ownerWallet + issuerWallet
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode);
  const deployTxData = (
    await factory.getDeployTransaction(ownerWallet.address, issuerWallet.address)
  ).data;
  const deployResult = await sendTx(deployer, undefined, deployTxData);
  assert.equal(deployResult.execResult.exceptionError, undefined, 'Contract deployment failed');
  assert.ok(deployResult.createdAddress, 'Deployed contract address missing');
  const contractAddress = ethers.getAddress(deployResult.createdAddress.toString());

  return {
    artifact,
    iface,
    deployer,
    ownerWallet,
    issuerWallet,
    backupIssuerWallet,
    student1,
    student2,
    attacker,
    contractAddress,
    sendTx,
    callView,
    decodeRevertErrorName,
  };
}

function makeStudentUidHash(uid: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(`edusphere:uid:${uid}`));
}

function makeClaimId(uidHash: string, activityId: string): string {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(['bytes32', 'string'], [uidHash, activityId])
  );
}

async function runTests() {
  const results: TestResult[] = [];
  const h = await setupHarness();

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

  await runCase('1. Compilation & Initial Governance Setup', async () => {
    const [contractOwner] = await h.callView(h.contractAddress, 'owner');
    const [issuerAuthorized] = await h.callView(h.contractAddress, 'isAuthorizedIssuer', [
      h.issuerWallet.address,
    ]);
    const [attackerAuthorized] = await h.callView(h.contractAddress, 'isAuthorizedIssuer', [
      h.attacker.address,
    ]);
    assert.equal(contractOwner, h.ownerWallet.address);
    assert.equal(issuerAuthorized, true);
    assert.equal(attackerAuthorized, false);

    // Also test zero owner rejection in constructor
    const factory = new ethers.ContractFactory(h.artifact.abi, h.artifact.bytecode);
    const badDeploy = (await factory.getDeployTransaction(ethers.ZeroAddress, h.issuerWallet.address))
      .data;
    const badRes = await h.sendTx(h.deployer, undefined, badDeploy);
    assert.ok(badRes.execResult.exceptionError, 'Zero-address owner should revert');
    assert.equal(h.decodeRevertErrorName(badRes.execResult), 'InvalidOwnerAddress');

    return `Solidity ${h.artifact.compilerVersion} (${h.artifact.evmVersion}); owner & issuer initialized`;
  });

  await runCase('2. Successful Reward Recording & Event Emission', async () => {
    const uidHash = makeStudentUidHash('student-uid-001');
    const activityId = 'course:gst-101-nigerian-peoples';
    const claimId = makeClaimId(uidHash, activityId);

    const data = h.iface.encodeFunctionData('recordRewardClaim', [
      claimId,
      h.student1.address,
      uidHash,
      activityId,
      RewardCategory.CourseCompletion,
      100,
    ]);
    const txRes = await h.sendTx(h.issuerWallet, h.contractAddress, data);
    assert.equal(txRes.execResult.exceptionError, undefined, 'Valid reward issuance reverted');

    const logs = txRes.receipt.logs || [];
    const parsedLogs = logs
      .map((rawLog: any) => {
        try {
          const topicsArr = Array.isArray(rawLog) ? rawLog[1] : rawLog.topics;
          const dataBytes = Array.isArray(rawLog) ? rawLog[2] : rawLog.data;
          return h.iface.parseLog({
            topics: topicsArr.map((t: Uint8Array) => ethers.hexlify(t)),
            data: ethers.hexlify(dataBytes),
          });
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const claimEvent = parsedLogs.find((ev) => ev?.name === 'RewardClaimRecorded');
    assert.ok(claimEvent, 'RewardClaimRecorded event was not emitted');
    assert.equal(claimEvent.args.claimId, claimId);
    assert.equal(claimEvent.args.recipient, h.student1.address);
    assert.equal(claimEvent.args.studentUidHash, uidHash);
    assert.equal(claimEvent.args.activityId, activityId);
    assert.equal(Number(claimEvent.args.category), RewardCategory.CourseCompletion);
    assert.equal(Number(claimEvent.args.rewardUnits), 100);
    assert.equal(claimEvent.args.issuer, h.issuerWallet.address);

    return `Recorded claim ${claimId.slice(0, 12)}... (100 EDU units, gasUsed=${txRes.totalGasSpent.toString()})`;
  });

  await runCase('3. Public Reward Verification (Valid & Nonexistent Claims)', async () => {
    const uidHash = makeStudentUidHash('student-uid-001');
    const activityId = 'course:gst-101-nigerian-peoples';
    const claimId = makeClaimId(uidHash, activityId);

    const [exists, claim] = await h.callView(h.contractAddress, 'verifyClaim', [claimId]);
    assert.equal(exists, true);
    assert.equal(claim.exists, true);
    assert.equal(claim.recipient, h.student1.address);
    assert.equal(claim.activityId, activityId);
    assert.equal(Number(claim.rewardUnits), 100);
    assert.ok(Number(claim.claimedAt) > 0);

    const [studentClaimed] = await h.callView(h.contractAddress, 'hasStudentClaimedActivity', [
      uidHash,
      activityId,
    ]);
    const [recipientClaimed] = await h.callView(
      h.contractAddress,
      'hasRecipientClaimedActivity',
      [h.student1.address, activityId]
    );
    assert.equal(studentClaimed, true);
    assert.equal(recipientClaimed, true);

    const unknownId = makeClaimId(uidHash, 'course:nonexistent');
    const [missingExists] = await h.callView(h.contractAddress, 'verifyClaim', [unknownId]);
    assert.equal(missingExists, false);

    return 'Public verifyClaim returned exact claim metadata and false for unissued claim';
  });

  await runCase('4. Duplicate Claim Rejection (Exact ID, Same Student, Same Wallet)', async () => {
    const uidHash = makeStudentUidHash('student-uid-001');
    const activityId = 'course:gst-101-nigerian-peoples';
    const existingClaimId = makeClaimId(uidHash, activityId);

    // 4a. Exact claimId replay
    const dupIdTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        existingClaimId,
        h.student1.address,
        uidHash,
        activityId,
        RewardCategory.CourseCompletion,
        100,
      ])
    );
    assert.ok(dupIdTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(dupIdTx.execResult), 'DuplicateClaim');

    // 4b. Different claimId & different wallet, but same studentUidHash + activityId
    const altClaimIdForSameStudent = ethers.keccak256(ethers.toUtf8Bytes('alt-claim-1'));
    const dupStudentTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        altClaimIdForSameStudent,
        h.student2.address,
        uidHash,
        activityId,
        RewardCategory.CourseCompletion,
        100,
      ])
    );
    assert.ok(dupStudentTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(dupStudentTx.execResult), 'DuplicateActivityClaim');

    // 4c. Different claimId & different studentUidHash, but same recipient wallet + activityId
    const otherUidHash = makeStudentUidHash('student-uid-999');
    const altClaimIdForSameWallet = ethers.keccak256(ethers.toUtf8Bytes('alt-claim-2'));
    const dupWalletTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        altClaimIdForSameWallet,
        h.student1.address,
        otherUidHash,
        activityId,
        RewardCategory.CourseCompletion,
        100,
      ])
    );
    assert.ok(dupWalletTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(dupWalletTx.execResult), 'DuplicateRecipientClaim');

    return 'Blocked DuplicateClaim, DuplicateActivityClaim, and DuplicateRecipientClaim';
  });

  await runCase('5. Unauthorized Issuer & Unauthorized Governance Rejection', async () => {
    const uidHash = makeStudentUidHash('student-uid-002');
    const activityId = 'quiz:utme-mathematics-01';
    const claimId = makeClaimId(uidHash, activityId);

    // Non-issuer cannot record claim
    const attackerClaimTx = await h.sendTx(
      h.attacker,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        claimId,
        h.attacker.address,
        uidHash,
        activityId,
        RewardCategory.QuizCompletion,
        50,
      ])
    );
    assert.ok(attackerClaimTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(attackerClaimTx.execResult), 'UnauthorizedIssuer');

    // Non-owner cannot authorize issuer
    const attackerSetIssuerTx = await h.sendTx(
      h.attacker,
      h.contractAddress,
      h.iface.encodeFunctionData('setIssuer', [h.attacker.address, true])
    );
    assert.ok(attackerSetIssuerTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(attackerSetIssuerTx.execResult), 'UnauthorizedOwner');

    // Owner authorizes backupIssuer, then revokes it -> revoked issuer is rejected
    const grantTx = await h.sendTx(
      h.ownerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('setIssuer', [h.backupIssuerWallet.address, true])
    );
    assert.equal(grantTx.execResult.exceptionError, undefined);

    const revokeTx = await h.sendTx(
      h.ownerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('setIssuer', [h.backupIssuerWallet.address, false])
    );
    assert.equal(revokeTx.execResult.exceptionError, undefined);

    const revokedAttemptTx = await h.sendTx(
      h.backupIssuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        claimId,
        h.student2.address,
        uidHash,
        activityId,
        RewardCategory.QuizCompletion,
        50,
      ])
    );
    assert.ok(revokedAttemptTx.execResult.exceptionError);
    assert.equal(h.decodeRevertErrorName(revokedAttemptTx.execResult), 'UnauthorizedIssuer');

    return 'Rejected non-issuer writes, non-owner admin writes, and revoked issuer claims';
  });

  await runCase('6. Invalid Recipient, Invalid Amount, & Malformed Inputs Rejection', async () => {
    const uidHash = makeStudentUidHash('student-uid-003');

    // Zero address recipient
    const zeroRecipTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        makeClaimId(uidHash, 'quiz:bad-1'),
        ethers.ZeroAddress,
        uidHash,
        'quiz:bad-1',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(zeroRecipTx.execResult), 'InvalidRecipientAddress');

    // Contract itself as recipient
    const selfRecipTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        makeClaimId(uidHash, 'quiz:bad-2'),
        h.contractAddress,
        uidHash,
        'quiz:bad-2',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(selfRecipTx.execResult), 'InvalidRecipientAddress');

    // Zero reward units
    const zeroAmountTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        makeClaimId(uidHash, 'quiz:bad-3'),
        h.student2.address,
        uidHash,
        'quiz:bad-3',
        RewardCategory.QuizCompletion,
        0,
      ])
    );
    assert.equal(h.decodeRevertErrorName(zeroAmountTx.execResult), 'InvalidRewardAmount');

    // Above MAX_REWARD_UNITS_PER_CLAIM (10,000)
    const hugeAmountTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        makeClaimId(uidHash, 'quiz:bad-4'),
        h.student2.address,
        uidHash,
        'quiz:bad-4',
        RewardCategory.QuizCompletion,
        10_001,
      ])
    );
    assert.equal(h.decodeRevertErrorName(hugeAmountTx.execResult), 'InvalidRewardAmount');

    // Empty activityId
    const emptyActTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        ethers.keccak256(ethers.toUtf8Bytes('empty-act')),
        h.student2.address,
        uidHash,
        '',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(emptyActTx.execResult), 'InvalidActivityId');

    // ActivityId containing '@' (email / PII)
    const emailActTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        ethers.keccak256(ethers.toUtf8Bytes('email-act')),
        h.student2.address,
        uidHash,
        'alice@unilag.edu.ng',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(emailActTx.execResult), 'InvalidActivityId');

    // ActivityId containing whitespace
    const spaceActTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        ethers.keccak256(ethers.toUtf8Bytes('space-act')),
        h.student2.address,
        uidHash,
        'course gst 101',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(spaceActTx.execResult), 'InvalidActivityId');

    // Oversized activityId (> 128 bytes)
    const oversizedActTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        ethers.keccak256(ethers.toUtf8Bytes('long-act')),
        h.student2.address,
        uidHash,
        `course:${'a'.repeat(130)}`,
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(oversizedActTx.execResult), 'InvalidActivityId');

    return 'Rejected address(0), self-contract, invalid units, empty/email/whitespace/oversized activityIds';
  });

  await runCase('7. Multiple Students & All 6 Educational Reward Categories', async () => {
    const scenarios = [
      {
        student: h.student2,
        uid: 'student-uid-002',
        activityId: 'quiz:utme-physics-01',
        category: RewardCategory.QuizCompletion,
        units: 35,
      },
      {
        student: h.student1,
        uid: 'student-uid-001',
        activityId: 'contribution:verified-solution-44',
        category: RewardCategory.VerifiedLearningContribution,
        units: 40,
      },
      {
        student: h.student2,
        uid: 'student-uid-002',
        activityId: 'resource:csc201-past-questions',
        category: RewardCategory.EducationalResourceContribution,
        units: 75,
      },
      {
        student: h.student1,
        uid: 'student-uid-001',
        activityId: 'community:study-group-mentor-w1',
        category: RewardCategory.CommunityParticipation,
        units: 20,
      },
      {
        student: h.student2,
        uid: 'student-uid-002',
        activityId: 'achievement:first-class-gst-honour',
        category: RewardCategory.AcademicAchievement,
        units: 150,
      },
    ];

    for (const sc of scenarios) {
      const uidHash = makeStudentUidHash(sc.uid);
      const claimId = makeClaimId(uidHash, sc.activityId);
      const res = await h.sendTx(
        h.issuerWallet,
        h.contractAddress,
        h.iface.encodeFunctionData('recordRewardClaim', [
          claimId,
          sc.student.address,
          uidHash,
          sc.activityId,
          sc.category,
          sc.units,
        ])
      );
      assert.equal(res.execResult.exceptionError, undefined, `Scenario ${sc.activityId} failed`);
    }

    const [totalCount] = await h.callView(h.contractAddress, 'totalClaimsCount');
    const [totalUnits] = await h.callView(h.contractAddress, 'totalRewardUnitsRecorded');
    const [s1Ids] = await h.callView(h.contractAddress, 'getRecipientClaimIds', [
      h.student1.address,
    ]);
    const [s2Count] = await h.callView(h.contractAddress, 'getRecipientClaimCount', [
      h.student2.address,
    ]);

    assert.equal(Number(totalCount), 6); // 1 from test #2 + 5 above
    assert.equal(Number(totalUnits), 100 + 35 + 40 + 75 + 20 + 150);
    assert.equal(s1Ids.length, 3);
    assert.equal(Number(s2Count), 3);

    const [page1] = await h.callView(h.contractAddress, 'getRecipientClaimIdsPaginated', [
      h.student1.address,
      0,
      2,
    ]);
    const [page2] = await h.callView(h.contractAddress, 'getRecipientClaimIdsPaginated', [
      h.student1.address,
      2,
      5,
    ]);
    const [pageEmptyOffset] = await h.callView(
      h.contractAddress,
      'getRecipientClaimIdsPaginated',
      [h.student1.address, 3, 5]
    );
    const [pageZeroLimit] = await h.callView(h.contractAddress, 'getRecipientClaimIdsPaginated', [
      h.student1.address,
      0,
      0,
    ]);

    assert.equal(page1.length, 2);
    assert.equal(page1[0], s1Ids[0]);
    assert.equal(page1[1], s1Ids[1]);
    assert.equal(page2.length, 1);
    assert.equal(page2[0], s1Ids[2]);
    assert.equal(pageEmptyOffset.length, 0);
    assert.equal(pageZeroLimit.length, 0);

    return `Recorded 6 claims across all 6 categories + verified paginated reads (totalUnits=${totalUnits.toString()})`;
  });

  await runCase('8. Pause Circuit-Breaker & Two-Step Governance Ownership Transfer', async () => {
    const pauseTx = await h.sendTx(
      h.ownerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('setPaused', [true])
    );
    assert.equal(pauseTx.execResult.exceptionError, undefined);

    const pausedUid = makeStudentUidHash('student-uid-009');
    const blockedTx = await h.sendTx(
      h.issuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('recordRewardClaim', [
        makeClaimId(pausedUid, 'quiz:while-paused'),
        h.student1.address,
        pausedUid,
        'quiz:while-paused',
        RewardCategory.QuizCompletion,
        25,
      ])
    );
    assert.equal(h.decodeRevertErrorName(blockedTx.execResult), 'ContractPaused');

    // Public verification still works while paused
    const [existingCount] = await h.callView(h.contractAddress, 'totalClaimsCount');
    assert.equal(Number(existingCount), 6);

    // Unpause
    await h.sendTx(
      h.ownerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('setPaused', [false])
    );

    // Two-step ownership transfer
    await h.sendTx(
      h.ownerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('transferOwnership', [h.backupIssuerWallet.address])
    );
    const badAccept = await h.sendTx(
      h.attacker,
      h.contractAddress,
      h.iface.encodeFunctionData('acceptOwnership', [])
    );
    assert.equal(h.decodeRevertErrorName(badAccept.execResult), 'UnauthorizedPendingOwner');

    await h.sendTx(
      h.backupIssuerWallet,
      h.contractAddress,
      h.iface.encodeFunctionData('acceptOwnership', [])
    );
    const [newOwner] = await h.callView(h.contractAddress, 'owner');
    assert.equal(newOwner, h.backupIssuerWallet.address);

    return 'Verified pause isolation and two-step ownership handoff';
  });

  console.log('\n=== EduSphereRewardRegistry Local EVM Test Suite ===');
  let failures = 0;
  for (const r of results) {
    console.log(`${r.passed ? '[PASS]' : '[FAIL]'} ${r.name} -> ${r.details}`);
    if (!r.passed) failures += 1;
  }
  console.log(`Summary: ${results.length - failures}/${results.length} test suites passed.\n`);
  if (failures > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
