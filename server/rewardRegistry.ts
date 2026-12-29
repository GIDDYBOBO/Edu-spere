import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';
import type { Firestore } from 'firebase-admin/firestore';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';
import { resolveProjectRoot } from './appPaths.ts';
import {
  ME_CHAIN_ID,
  ME_EVM_CHAIN_ID,
  ME_TESTNET_EXPLORER_URL,
  getWalletSessionForUid,
  isWalletLockOwnedByUid,
} from './meNetwork.ts';
import {
  getAdminFirestoreInstance,
  getVerifiedServerLearningAttestation,
  loadFirebaseAdminProjectMeta,
  sanitizeFirestoreDocId,
  type LearningAttestationStoreAdapter,
  type ServerAttestedLearningRecord,
} from './learningAttestation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Per-process ephemeral fallback salt used ONLY in pre-deployment preview when no secret salt is set.
// Live issuance is strictly blocked until a durable >= 32-char secret salt is configured in Secret Manager.
const EPHEMERAL_PREVIEW_UID_SALT = crypto.randomBytes(32).toString('hex');
const DEFAULT_LOCK_LEASE_MS = 90_000; // 90 seconds active broadcast lease

export enum RewardCategoryCode {
  CourseCompletion = 0,
  QuizCompletion = 1,
  VerifiedLearningContribution = 2,
  EducationalResourceContribution = 3,
  CommunityParticipation = 4,
  AcademicAchievement = 5,
}

export type RewardActivityKind =
  | 'course_completion'
  | 'quiz_completion'
  | 'verified_learning_contribution'
  | 'educational_resource_contribution'
  | 'community_participation'
  | 'academic_achievement';

const ACTIVITY_KIND_TO_CATEGORY: Record<RewardActivityKind, RewardCategoryCode> = {
  course_completion: RewardCategoryCode.CourseCompletion,
  quiz_completion: RewardCategoryCode.QuizCompletion,
  verified_learning_contribution: RewardCategoryCode.VerifiedLearningContribution,
  educational_resource_contribution: RewardCategoryCode.EducationalResourceContribution,
  community_participation: RewardCategoryCode.CommunityParticipation,
  academic_achievement: RewardCategoryCode.AcademicAchievement,
};

const FIXED_CONTRIBUTION_SCHEDULE: Record<
  Exclude<RewardActivityKind, 'course_completion' | 'quiz_completion'>,
  { rewardUnits: number; label: string; verificationSource: string }
> = {
  verified_learning_contribution: {
    rewardUnits: 25,
    label: 'Verified Learning Contribution',
    verificationSource: 'server_moderation_ledger',
  },
  educational_resource_contribution: {
    rewardUnits: 30,
    label: 'Educational Resource Contribution',
    verificationSource: 'shared_resources',
  },
  community_participation: {
    rewardUnits: 15,
    label: 'Community Participation Milestone',
    verificationSource: 'community_posts',
  },
  academic_achievement: {
    rewardUnits: 50,
    label: 'Academic Achievement Distinction',
    verificationSource: 'certificates',
  },
};

interface CompiledArtifactJson {
  contractName?: string;
  compilerVersion?: string;
  evmVersion?: string;
  abi?: ethers.InterfaceAbi;
  bytecode?: string;
}

function loadCompiledArtifact(): CompiledArtifactJson | null {
  try {
    const artifactPath = path.resolve(
      resolveProjectRoot(__dirname),
      'contracts',
      'artifacts',
      'EduSphereRewardRegistry.json'
    );
    if (!fs.existsSync(artifactPath)) {
      return null;
    }
    return JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as CompiledArtifactJson;
  } catch {
    return null;
  }
}

function resolveOptionalHttpsUrl(raw: string | undefined): string | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (
      parsed.protocol !== 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------
// Versioned HMAC Student Identity Strategy (Phase C.2)
// ------------------------------------------------------------------

export function getActiveIdentityVersion(): string {
  const raw = String(process.env.REWARD_UID_HASH_ACTIVE_VERSION || 'v1')
    .trim()
    .toLowerCase();
  if (/^v[1-9]\d*$/.test(raw)) {
    return raw;
  }
  return 'v1';
}

function getExplicitSecretForIdentityVersion(version: string): string | null {
  const normalizedVersion = version.trim().toLowerCase();
  const upperSuffix = normalizedVersion.toUpperCase();
  const versionedEnv = String(process.env[`REWARD_UID_HASH_SALT_${upperSuffix}`] || '').trim();
  if (versionedEnv.length >= 32) {
    return versionedEnv;
  }
  // Backward-compatible support for REWARD_UID_HASH_SALT as v1 default secret
  if (normalizedVersion === 'v1') {
    const legacyDefaultEnv = String(process.env.REWARD_UID_HASH_SALT || '').trim();
    if (legacyDefaultEnv.length >= 32) {
      return legacyDefaultEnv;
    }
  }
  return null;
}

export function listConfiguredIdentityVersions(): string[] {
  const versions = new Set<string>();
  if (String(process.env.REWARD_UID_HASH_SALT || '').trim().length >= 32) {
    versions.add('v1');
  }
  for (const [envKey, envVal] of Object.entries(process.env)) {
    const match = /^REWARD_UID_HASH_SALT_(V[1-9]\d*)$/.exec(envKey);
    if (match && String(envVal || '').trim().length >= 32) {
      versions.add(match[1].toLowerCase());
    }
  }
  return Array.from(versions).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

function getConfiguredUidSalt(versionOverride?: string): {
  version: string;
  configured: boolean;
  key: string;
} {
  const version = (versionOverride || getActiveIdentityVersion()).trim().toLowerCase();
  const explicit = getExplicitSecretForIdentityVersion(version);
  if (explicit) {
    return { version, configured: true, key: explicit };
  }
  if (!versionOverride || version === getActiveIdentityVersion()) {
    return { version, configured: false, key: EPHEMERAL_PREVIEW_UID_SALT };
  }
  throw new Error(
    `Secret salt for retired/requested identity version "${version}" is not configured.`
  );
}

export interface VersionedStudentIdentityDigest {
  identityVersion: string;
  studentUidHash: string;
  isDurableSecret: boolean;
  mode: 'hmac_sha256_versioned_secret_salt' | 'ephemeral_preview_salt_only';
}

/**
 * Computes a versioned, domain-separated, correlation-resistant pseudonymous bytes32 digest
 * for a Firebase UID using server-only HMAC-SHA256.
 * Rotating key versions MUST retain read-only prior secrets (REWARD_UID_HASH_SALT_V1, etc.)
 * so legacy claims remain deduplicated across wallet changes and verifiable on-chain.
 */
export function computeVersionedStudentUidHash(
  uid: string,
  versionOverride?: string
): VersionedStudentIdentityDigest {
  const cleanedUid = String(uid || '').trim();
  if (!cleanedUid) {
    throw new Error('Cannot hash an empty student UID.');
  }
  const saltMeta = getConfiguredUidSalt(versionOverride);
  const digest = crypto
    .createHmac('sha256', saltMeta.key)
    .update(`edusphere:uid:${saltMeta.version}:${cleanedUid}`, 'utf8')
    .digest('hex');

  return {
    identityVersion: saltMeta.version,
    studentUidHash: `0x${digest}`,
    isDurableSecret: saltMeta.configured,
    mode: saltMeta.configured
      ? 'hmac_sha256_versioned_secret_salt'
      : 'ephemeral_preview_salt_only',
  };
}

export function computeStudentUidHash(uid: string, versionOverride?: string): string {
  return computeVersionedStudentUidHash(uid, versionOverride).studentUidHash;
}

/**
 * Returns the active identity digest plus all configured retained historical version digests
 * for this UID so salt rotation never permits bypassing on-chain duplicate-activity guards.
 */
export function resolveCandidateStudentIdentityHashes(uid: string): VersionedStudentIdentityDigest[] {
  const active = computeVersionedStudentUidHash(uid);
  const byHash = new Map<string, VersionedStudentIdentityDigest>();
  byHash.set(active.studentUidHash.toLowerCase(), active);

  for (const version of listConfiguredIdentityVersions()) {
    try {
      const candidate = computeVersionedStudentUidHash(uid, version);
      const key = candidate.studentUidHash.toLowerCase();
      if (!byHash.has(key)) {
        byHash.set(key, candidate);
      }
    } catch {
      // ignore missing non-configured version
    }
  }

  return Array.from(byHash.values());
}

export function getActiveClaimLockPersistenceInfo(): {
  claimLockPersistenceMode: 'firestore_atomic_transactions' | 'in_memory_process_only';
  persistentStorageEnabled: boolean;
  supportsMultiInstanceLocking: boolean;
  supportsServerRestarts: boolean;
  blocker: string | null;
} {
  const persistent =
    String(process.env.PERSISTENT_ME_WALLET_STORAGE_ENABLED || '').toLowerCase() === 'true';

  if (!persistent) {
    return {
      claimLockPersistenceMode: 'in_memory_process_only',
      persistentStorageEnabled: false,
      supportsMultiInstanceLocking: false,
      supportsServerRestarts: false,
      blocker:
        'Claim locks currently run in process memory only. Persistent distributed locking requires GCP IAM roles/datastore.user and PERSISTENT_ME_WALLET_STORAGE_ENABLED=true.',
    };
  }

  return {
    claimLockPersistenceMode: 'firestore_atomic_transactions',
    persistentStorageEnabled: true,
    supportsMultiInstanceLocking: true,
    supportsServerRestarts: true,
    blocker: null,
  };
}

export function getRewardRegistryConfigStatus() {
  const artifact = loadCompiledArtifact();
  const rawAddress = String(process.env.ME_REWARD_REGISTRY_CONTRACT_ADDRESS || '').trim();
  const contractAddress =
    rawAddress && ethers.isAddress(rawAddress) ? ethers.getAddress(rawAddress) : null;
  const evmRpcUrl = resolveOptionalHttpsUrl(process.env.ME_EVM_RPC_URL);
  const issuerSignerConfigured = Boolean(
    String(process.env.ME_REWARD_ISSUER_PRIVATE_KEY || '').trim()
  );
  const activeSalt = getConfiguredUidSalt();
  const configuredVersions = listConfiguredIdentityVersions();
  const lockPersistence = getActiveClaimLockPersistenceInfo();
  const persistentWalletBindingEnabled = lockPersistence.persistentStorageEnabled;
  const issuanceFlagEnabled =
    String(process.env.REWARD_REGISTRY_ISSUANCE_ENABLED || '').toLowerCase() === 'true';

  const deploymentApprovedAndConfigured = Boolean(contractAddress);
  const liveIssuanceReady =
    issuanceFlagEnabled &&
    deploymentApprovedAndConfigured &&
    Boolean(evmRpcUrl) &&
    issuerSignerConfigured &&
    activeSalt.configured &&
    persistentWalletBindingEnabled;

  const blockingReasons: string[] = [];
  if (!deploymentApprovedAndConfigured) {
    blockingReasons.push(
      'Contract has not been deployed (deployment requires explicit owner approval).'
    );
  }
  if (!evmRpcUrl) {
    blockingReasons.push(
      'Public HTTPS EVM JSON-RPC endpoint (ME_EVM_RPC_URL) is not verified/configured.'
    );
  }
  if (!issuerSignerConfigured) {
    blockingReasons.push(
      'Protected backend issuer key (ME_REWARD_ISSUER_PRIVATE_KEY) is not configured.'
    );
  }
  if (!activeSalt.configured) {
    blockingReasons.push(
      `Durable server-only HMAC salt for active identity version "${activeSalt.version}" (REWARD_UID_HASH_SALT_${activeSalt.version.toUpperCase()} or REWARD_UID_HASH_SALT, >= 32 chars) is not configured.`
    );
  }
  if (!persistentWalletBindingEnabled) {
    blockingReasons.push(
      'Wallet bindings, learning attestations, and claim locks are in-memory only; persistent Firestore IAM (roles/datastore.user) is not enabled.'
    );
  }
  if (!issuanceFlagEnabled) {
    blockingReasons.push(
      'Live reward claim issuance flag is intentionally disabled for pre-deployment security hardening.'
    );
  }

  return {
    ok: true,
    contractName: artifact?.contractName || 'EduSphereRewardRegistry',
    compiled: Boolean(artifact?.bytecode && artifact?.abi),
    compilerVersion: artifact?.compilerVersion || '0.8.17',
    evmVersion: artifact?.evmVersion || 'london',
    deployed: deploymentApprovedAndConfigured,
    contractAddress,
    explorerContractUrl: contractAddress
      ? `${ME_TESTNET_EXPLORER_URL}/accountDetails/${contractAddress}`
      : null,
    targetNetwork: {
      cosmosChainId: ME_CHAIN_ID,
      evmChainId: ME_EVM_CHAIN_ID,
      evmRpcConfigured: Boolean(evmRpcUrl),
    },
    tokenDesign: {
      isErc20Token: false,
      nonFinancialRegistryOnly: true,
      monetaryValue: false,
      transferable: false,
      cashRedemption: false,
      offChainEduLedgerPreserved: true,
    },
    privacyControls: {
      activeIdentityVersion: activeSalt.version,
      retainedIdentityVersions: configuredVersions,
      uidHashingMode: activeSalt.configured
        ? 'hmac_sha256_versioned_secret_salt'
        : 'ephemeral_preview_salt_only',
      uidPrivacySaltConfigured: activeSalt.configured,
      piiStoredOnChain: false,
      opaqueActivityIdsRequired: true,
    },
    issuerArchitecture: {
      issuerSignerConfigured,
      persistentWalletBindingEnabled,
      claimLockPersistenceMode: lockPersistence.claimLockPersistenceMode,
      supportsMultiInstanceLocking: lockPersistence.supportsMultiInstanceLocking,
      learningProofAuthority: 'server_attested_only',
      liveIssuanceEnabled: liveIssuanceReady,
      blockingReasons,
    },
    supportedCategories: [
      'course_completion',
      'quiz_completion',
      'verified_learning_contribution',
      'educational_resource_contribution',
      'community_participation',
      'academic_achievement',
    ],
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Strictly validates that an activity identifier is an opaque ASCII slug (no spaces, emails/@, or PII).
 * Rejects malformed values instead of silently stripping unsafe characters.
 */
export function normalizeCanonicalActivityId(
  kind: RewardActivityKind,
  rawActivityId: string
): string | null {
  const trimmed = String(rawActivityId || '').trim();
  if (!trimmed || trimmed.length > 96) return null;

  if (!/^[a-z0-9][a-z0-9:_-]*$/.test(trimmed.toLowerCase()) || trimmed.includes('@')) {
    return null;
  }

  const normalized = trimmed.toLowerCase();
  const prefixMap: Record<RewardActivityKind, string> = {
    course_completion: 'course:',
    quiz_completion: 'quiz:',
    verified_learning_contribution: 'contribution:',
    educational_resource_contribution: 'resource:',
    community_participation: 'community:',
    academic_achievement: 'achievement:',
  };
  const prefix = prefixMap[kind];
  const bare = normalized.includes(':')
    ? normalized.startsWith(prefix)
      ? normalized.slice(prefix.length)
      : null
    : normalized;

  if (!bare || !/^[a-z0-9][a-z0-9_-]{1,80}$/.test(bare)) {
    return null;
  }

  const canonical = `${prefix}${bare}`;
  if (canonical.length > 128) return null;
  return canonical;
}

export function computeDeterministicClaimId(
  studentUidHash: string,
  canonicalActivityId: string
): string {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['bytes32', 'string'],
      [studentUidHash, canonicalActivityId]
    )
  );
}

/**
 * Authoritatively resolves educational reward units from server-trusted catalog & policy tables.
 * Any reward amount, category override, or completion flag sent by a browser client is strictly ignored.
 */
export function resolveServerAuthoritativeRewardSpec(params: {
  activityKind: RewardActivityKind;
  activityId: string;
}):
  | {
      ok: true;
      categoryCode: RewardCategoryCode;
      canonicalActivityId: string;
      rewardUnits: number;
      passScorePercent: number;
      title: string;
      firestoreCollection: string;
      expectedDocIdSuffix: string;
    }
  | { ok: false; error: string } {
  const rawId = String(params.activityId || '').trim();
  if (!rawId) {
    return { ok: false, error: 'Activity identifier is required.' };
  }

  if (params.activityKind === 'course_completion') {
    const canonical = normalizeCanonicalActivityId('course_completion', rawId);
    if (!canonical) {
      return { ok: false, error: 'Invalid course activity identifier format.' };
    }
    const bareId = canonical.slice('course:'.length);
    const course = LEARNING_COURSES.find((c) => c.id.toLowerCase() === bareId);
    if (!course) {
      return { ok: false, error: `Unknown EduSphere learning course "${bareId}".` };
    }
    return {
      ok: true,
      categoryCode: RewardCategoryCode.CourseCompletion,
      canonicalActivityId: `course:${course.id}`,
      rewardUnits: course.rewardEdu,
      passScorePercent: course.passScorePercent,
      title: course.title,
      firestoreCollection: 'certificates',
      expectedDocIdSuffix: course.id,
    };
  }

  if (params.activityKind === 'quiz_completion') {
    const canonical = normalizeCanonicalActivityId('quiz_completion', rawId);
    if (!canonical) {
      return { ok: false, error: 'Invalid quiz activity identifier format.' };
    }
    const bareId = canonical.slice('quiz:'.length);
    const quiz = PRACTICE_QUIZZES.find((q) => q.id.toLowerCase() === bareId);
    if (!quiz) {
      return { ok: false, error: `Unknown EduSphere practice quiz "${bareId}".` };
    }
    return {
      ok: true,
      categoryCode: RewardCategoryCode.QuizCompletion,
      canonicalActivityId: `quiz:${quiz.id}`,
      rewardUnits: quiz.rewardEdu,
      passScorePercent: quiz.passScorePercent,
      title: quiz.title,
      firestoreCollection: 'quiz_attempts',
      expectedDocIdSuffix: quiz.id,
    };
  }

  const canonical = normalizeCanonicalActivityId(params.activityKind, rawId);
  if (!canonical) {
    return {
      ok: false,
      error:
        'Invalid opaque activity identifier. Use lowercase letters, numbers, hyphens, or underscores only (never emails or personal text).',
    };
  }

  const fixedSpec = FIXED_CONTRIBUTION_SCHEDULE[params.activityKind];
  return {
    ok: true,
    categoryCode: ACTIVITY_KIND_TO_CATEGORY[params.activityKind],
    canonicalActivityId: canonical,
    rewardUnits: fixedSpec.rewardUnits,
    passScorePercent: 0,
    title: fixedSpec.label,
    firestoreCollection: fixedSpec.verificationSource,
    expectedDocIdSuffix: canonical.split(':')[1] || rawId,
  };
}

function readFirestoreNumericField(field?: {
  integerValue?: string;
  doubleValue?: number;
}): number | null {
  if (!field) return null;
  if (typeof field.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return field.doubleValue;
  }
  if (typeof field.integerValue === 'string' && field.integerValue.trim() !== '') {
    const parsed = Number(field.integerValue);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Inspects legacy client-created Firestore records strictly for diagnostic / migration display.
 * Client-created Firestore documents in `certificates` or `quiz_attempts` are NEVER treated
 * as authoritative proof for on-chain reward issuance.
 */
async function inspectLegacyClientFirestoreProof(params: {
  uid: string;
  idToken: string;
  collectionName: 'certificates' | 'quiz_attempts';
  activityRecordId: string;
  requiredPassScorePercent: number;
}): Promise<{ legacyRecordValidShape: boolean; detail: string }> {
  const { projectId, databaseId } = loadFirebaseAdminProjectMeta();
  if (!projectId) {
    return { legacyRecordValidShape: false, detail: 'Firebase project ID unavailable.' };
  }

  const docId = `${params.uid}__${params.activityRecordId}`;
  const dbName = databaseId && databaseId !== '(default)' ? databaseId : '(default)';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbName)}/documents/${encodeURIComponent(
    params.collectionName
  )}/${encodeURIComponent(docId)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${params.idToken}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      return {
        legacyRecordValidShape: false,
        detail: `No legacy ${params.collectionName} record found.`,
      };
    }
    const docData = (await resp.json()) as {
      fields?: {
        uid?: { stringValue?: string };
        courseId?: { stringValue?: string };
        quizId?: { stringValue?: string };
        passed?: { booleanValue?: boolean };
        scorePercent?: { integerValue?: string; doubleValue?: number };
      };
    };

    const storedActivityId =
      params.collectionName === 'certificates'
        ? docData?.fields?.courseId?.stringValue
        : docData?.fields?.quizId?.stringValue;
    const scorePercent = readFirestoreNumericField(docData?.fields?.scorePercent);
    const valid =
      docData?.fields?.uid?.stringValue === params.uid &&
      storedActivityId === params.activityRecordId &&
      scorePercent !== null &&
      scorePercent >= params.requiredPassScorePercent &&
      (params.collectionName !== 'quiz_attempts' || docData?.fields?.passed?.booleanValue === true);

    return {
      legacyRecordValidShape: valid,
      detail: valid
        ? `Legacy client-writable record exists in ${params.collectionName}/${docId}, which is NOT accepted for on-chain rewards without server-attested grading.`
        : `Legacy ${params.collectionName}/${docId} failed field validation.`,
    };
  } catch {
    return { legacyRecordValidShape: false, detail: 'Legacy Firestore lookup timed out.' };
  } finally {
    clearTimeout(timer);
  }
}

export async function buildValidatedRewardClaimPreview(params: {
  uid: string;
  idToken: string;
  activityKind: RewardActivityKind;
  activityId: string;
  attestationStore?: LearningAttestationStoreAdapter;
}) {
  const status = getRewardRegistryConfigStatus();
  const spec = resolveServerAuthoritativeRewardSpec({
    activityKind: params.activityKind,
    activityId: params.activityId,
  });

  if (!spec.ok) {
    return { ok: false as const, status: 400, error: spec.error };
  }

  const walletSession = await getWalletSessionForUid(params.uid, false);
  const walletOwnershipValid = Boolean(
    walletSession &&
      walletSession.uid === params.uid &&
      walletSession.ownershipVerified &&
      isWalletLockOwnedByUid(
        params.uid,
        walletSession.derivedMeAddress,
        walletSession.derivedEvmAddress
      )
  );

  const identityDigest = computeVersionedStudentUidHash(params.uid);
  const claimId = computeDeterministicClaimId(
    identityDigest.studentUidHash,
    spec.canonicalActivityId
  );

  let activityCompleted = false;
  let proofTrustLevel: 'server_attested' | 'legacy_unattested_client_record' | 'none' = 'none';
  let activityVerificationNote = '';
  let attestationSummary: Pick<
    ServerAttestedLearningRecord,
    'attestationId' | 'scorePercent' | 'verifiedAt' | 'durablePersisted'
  > | null = null;

  if (
    params.activityKind === 'course_completion' ||
    params.activityKind === 'quiz_completion'
  ) {
    const serverProof = await getVerifiedServerLearningAttestation({
      uid: params.uid,
      canonicalActivityId: spec.canonicalActivityId,
      requiredPassScorePercent: spec.passScorePercent,
      store: params.attestationStore,
    });

    if (serverProof.verified && serverProof.record) {
      activityCompleted = true;
      proofTrustLevel = 'server_attested';
      activityVerificationNote = serverProof.reason;
      attestationSummary = {
        attestationId: serverProof.record.attestationId,
        scorePercent: serverProof.record.scorePercent,
        verifiedAt: serverProof.record.verifiedAt,
        durablePersisted: serverProof.record.durablePersisted,
      };
    } else {
      const legacyCheck = await inspectLegacyClientFirestoreProof({
        uid: params.uid,
        idToken: params.idToken,
        collectionName:
          params.activityKind === 'course_completion' ? 'certificates' : 'quiz_attempts',
        activityRecordId: spec.expectedDocIdSuffix,
        requiredPassScorePercent: spec.passScorePercent,
      });
      activityCompleted = false;
      proofTrustLevel = legacyCheck.legacyRecordValidShape
        ? 'legacy_unattested_client_record'
        : 'none';
      activityVerificationNote = legacyCheck.legacyRecordValidShape
        ? `${legacyCheck.detail} Re-submit the assessment through /api/academy/submit-assessment for server-attested verification.`
        : serverProof.reason;
    }
  } else {
    activityCompleted = false;
    proofTrustLevel = 'none';
    activityVerificationNote =
      'Contribution and achievement awards require backend moderator attestation and persistent Firestore audit storage before on-chain issuance.';
  }

  return {
    ok: true as const,
    status: 200,
    issuanceExecuted: false,
    liveIssuanceAllowed: status.issuerArchitecture.liveIssuanceEnabled,
    blockingReasons: status.issuerArchitecture.blockingReasons,
    claimPreview: {
      claimId,
      identityVersion: identityDigest.identityVersion,
      studentUidHash: identityDigest.studentUidHash,
      recipientEvmAddress: walletOwnershipValid ? walletSession!.derivedEvmAddress : null,
      walletSessionConnected: walletOwnershipValid,
      walletPersistenceMode: walletOwnershipValid ? 'session_verified' : 'not_connected',
      claimLockPersistenceMode: status.issuerArchitecture.claimLockPersistenceMode,
      canonicalActivityId: spec.canonicalActivityId,
      activityTitle: spec.title,
      categoryCode: spec.categoryCode,
      serverAuthoritativeRewardUnits: spec.rewardUnits,
      unitLabel: 'EDU Registry Units (Non-Monetary)',
      activityCompleted,
      proofTrustLevel,
      attestationSummary,
      activityVerificationNote,
    },
  };
}

// ------------------------------------------------------------------
// Durable Claim Issuance Coordinator & Atomic Lock Adapters (Phase C.2)
// ------------------------------------------------------------------

export type DurableClaimLockStatus =
  | 'locked_pending_submit'
  | 'tx_submitted_pending'
  | 'confirmed_successful'
  | 'tx_failed_recoverable';

export interface DurableClaimLockRecord {
  lockKey: string;
  claimId: string;
  uid: string;
  identityVersion: string;
  studentUidHash: string;
  canonicalActivityId: string;
  recipientEvmAddress: string;
  rewardUnits: number;
  status: DurableClaimLockStatus;
  txHash: string | null;
  attemptCount: number;
  leaseExpiresAtMs: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimLockAcquireInput {
  lockKey: string;
  claimId: string;
  uid: string;
  identityVersion: string;
  studentUidHash: string;
  canonicalActivityId: string;
  recipientEvmAddress: string;
  rewardUnits: number;
  leaseTtlMs?: number;
  nowMs?: number;
}

export type ClaimLockAcquireResult =
  | { acquired: true; record: DurableClaimLockRecord }
  | {
      acquired: false;
      reason:
        | 'already_in_flight'
        | 'already_confirmed'
        | 'duplicate_claim_id'
        | 'duplicate_student_activity'
        | 'duplicate_recipient_activity'
        | 'stale_lease_requires_reconcile';
      existing: DurableClaimLockRecord;
    };

export interface ClaimLockStoreAdapter {
  readonly kind: 'in_memory' | 'firestore_atomic';
  acquireLock(params: ClaimLockAcquireInput): Promise<ClaimLockAcquireResult>;
  markTxSubmitted(lockKey: string, txHash: string): Promise<DurableClaimLockRecord>;
  markTxConfirmed(lockKey: string, txHash: string): Promise<DurableClaimLockRecord>;
  reconcileConfirmedLock(params: {
    lockKey: string;
    claimId: string;
    uid: string;
    identityVersion: string;
    studentUidHash: string;
    canonicalActivityId: string;
    recipientEvmAddress: string;
    rewardUnits: number;
    txHash: string;
  }): Promise<DurableClaimLockRecord>;
  markTxFailed(lockKey: string, errorMessage: string): Promise<DurableClaimLockRecord>;
  getLock(lockKey: string): Promise<DurableClaimLockRecord | null>;
}

function makeUniquenessKeys(params: {
  studentUidHash: string;
  recipientEvmAddress: string;
  canonicalActivityId: string;
}) {
  const activityKeyHash = ethers.keccak256(ethers.toUtf8Bytes(params.canonicalActivityId));
  const studentActivityKey = sanitizeFirestoreDocId(
    `${params.studentUidHash.toLowerCase()}__${activityKeyHash}`
  );
  const recipientActivityKey = sanitizeFirestoreDocId(
    `${params.recipientEvmAddress.toLowerCase()}__${activityKeyHash}`
  );
  return { activityKeyHash, studentActivityKey, recipientActivityKey };
}

/**
 * Shared state backend interface used both by real Firestore transactions and deterministic
 * multi-instance conflict simulation tests (without touching live Firestore when IAM is disabled).
 */
export interface TransactionalDocBackend {
  runAtomic<T>(
    fn: (tx: {
      get: (collection: string, docId: string) => Promise<Record<string, unknown> | null>;
      set: (collection: string, docId: string, data: Record<string, unknown>) => void;
    }) => Promise<T>
  ): Promise<T>;
}

export function createTransactionalClaimLockStore(
  backend: TransactionalDocBackend,
  kind: 'in_memory' | 'firestore_atomic' = 'firestore_atomic'
): ClaimLockStoreAdapter {
  return {
    kind,
    async acquireLock(params) {
      const now = params.nowMs ?? Date.now();
      const nowIso = new Date(now).toISOString();
      const leaseTtlMs = params.leaseTtlMs ?? DEFAULT_LOCK_LEASE_MS;
      const sanitizedLockKey = sanitizeFirestoreDocId(params.lockKey);
      const { studentActivityKey, recipientActivityKey } = makeUniquenessKeys(params);

      return backend.runAtomic<ClaimLockAcquireResult>(async (tx) => {
        const [rawLock, rawClaimIdIdx, rawStudentActIdx, rawRecipActIdx] = await Promise.all([
          tx.get('server_reward_claim_locks', sanitizedLockKey),
          tx.get('server_reward_claim_ids', params.claimId.toLowerCase()),
          tx.get('server_reward_student_claims', studentActivityKey),
          tx.get('server_reward_recipient_claims', recipientActivityKey),
        ]);

        const existing = rawLock as DurableClaimLockRecord | null;

        if (rawClaimIdIdx && (!existing || rawClaimIdIdx.lockKey !== sanitizedLockKey)) {
          const holder = (await tx.get(
            'server_reward_claim_locks',
            String(rawClaimIdIdx.lockKey)
          )) as DurableClaimLockRecord | null;
          if (holder && holder.status === 'confirmed_successful') {
            return { acquired: false, reason: 'duplicate_claim_id', existing: holder };
          }
          if (
            holder &&
            (holder.status === 'tx_submitted_pending' ||
              (holder.status === 'locked_pending_submit' && now < holder.leaseExpiresAtMs))
          ) {
            return { acquired: false, reason: 'duplicate_claim_id', existing: holder };
          }
        }

        if (rawStudentActIdx && rawStudentActIdx.lockKey !== sanitizedLockKey) {
          const holder = (await tx.get(
            'server_reward_claim_locks',
            String(rawStudentActIdx.lockKey)
          )) as DurableClaimLockRecord | null;
          if (
            holder &&
            (holder.status === 'confirmed_successful' ||
              holder.status === 'tx_submitted_pending' ||
              (holder.status === 'locked_pending_submit' && now < holder.leaseExpiresAtMs))
          ) {
            return {
              acquired: false,
              reason: 'duplicate_student_activity',
              existing: holder,
            };
          }
        }

        if (rawRecipActIdx && rawRecipActIdx.lockKey !== sanitizedLockKey) {
          const holder = (await tx.get(
            'server_reward_claim_locks',
            String(rawRecipActIdx.lockKey)
          )) as DurableClaimLockRecord | null;
          if (
            holder &&
            (holder.status === 'confirmed_successful' ||
              holder.status === 'tx_submitted_pending' ||
              (holder.status === 'locked_pending_submit' && now < holder.leaseExpiresAtMs))
          ) {
            return {
              acquired: false,
              reason: 'duplicate_recipient_activity',
              existing: holder,
            };
          }
        }

        if (existing) {
          if (existing.status === 'confirmed_successful') {
            return { acquired: false, reason: 'already_confirmed', existing };
          }
          if (existing.status === 'tx_submitted_pending') {
            return { acquired: false, reason: 'already_in_flight', existing };
          }
          if (existing.status === 'locked_pending_submit') {
            if (now < existing.leaseExpiresAtMs) {
              return { acquired: false, reason: 'already_in_flight', existing };
            }
            return { acquired: false, reason: 'stale_lease_requires_reconcile', existing };
          }
        }

        const nextRecord: DurableClaimLockRecord = existing
          ? {
              ...existing,
              claimId: params.claimId,
              identityVersion: params.identityVersion,
              studentUidHash: params.studentUidHash,
              recipientEvmAddress: params.recipientEvmAddress,
              rewardUnits: params.rewardUnits,
              status: 'locked_pending_submit',
              attemptCount: existing.attemptCount + 1,
              leaseExpiresAtMs: now + leaseTtlMs,
              lastError: null,
              updatedAt: nowIso,
            }
          : {
              lockKey: sanitizedLockKey,
              claimId: params.claimId,
              uid: params.uid,
              identityVersion: params.identityVersion,
              studentUidHash: params.studentUidHash,
              canonicalActivityId: params.canonicalActivityId,
              recipientEvmAddress: params.recipientEvmAddress,
              rewardUnits: params.rewardUnits,
              status: 'locked_pending_submit',
              txHash: null,
              attemptCount: 1,
              leaseExpiresAtMs: now + leaseTtlMs,
              lastError: null,
              createdAt: nowIso,
              updatedAt: nowIso,
            };

        tx.set('server_reward_claim_locks', sanitizedLockKey, nextRecord as unknown as Record<string, unknown>);
        tx.set('server_reward_claim_ids', params.claimId.toLowerCase(), {
          claimId: params.claimId,
          lockKey: sanitizedLockKey,
          uid: params.uid,
          updatedAt: nowIso,
        });
        tx.set('server_reward_student_claims', studentActivityKey, {
          studentUidHash: params.studentUidHash,
          canonicalActivityId: params.canonicalActivityId,
          lockKey: sanitizedLockKey,
          updatedAt: nowIso,
        });
        tx.set('server_reward_recipient_claims', recipientActivityKey, {
          recipientEvmAddress: params.recipientEvmAddress.toLowerCase(),
          canonicalActivityId: params.canonicalActivityId,
          lockKey: sanitizedLockKey,
          updatedAt: nowIso,
        });

        return { acquired: true, record: nextRecord };
      });
    },

    async markTxSubmitted(lockKey, txHash) {
      const sanitizedLockKey = sanitizeFirestoreDocId(lockKey);
      return backend.runAtomic(async (tx) => {
        const cur = (await tx.get(
          'server_reward_claim_locks',
          sanitizedLockKey
        )) as DurableClaimLockRecord | null;
        if (!cur) throw new Error(`Missing claim lock "${sanitizedLockKey}".`);
        const updated: DurableClaimLockRecord = {
          ...cur,
          status: 'tx_submitted_pending',
          txHash,
          updatedAt: new Date().toISOString(),
        };
        tx.set(
          'server_reward_claim_locks',
          sanitizedLockKey,
          updated as unknown as Record<string, unknown>
        );
        return updated;
      });
    },

    async markTxConfirmed(lockKey, txHash) {
      const sanitizedLockKey = sanitizeFirestoreDocId(lockKey);
      return backend.runAtomic(async (tx) => {
        const cur = (await tx.get(
          'server_reward_claim_locks',
          sanitizedLockKey
        )) as DurableClaimLockRecord | null;
        if (!cur) throw new Error(`Missing claim lock "${sanitizedLockKey}".`);
        const nowIso = new Date().toISOString();
        const updated: DurableClaimLockRecord = {
          ...cur,
          status: 'confirmed_successful',
          txHash: txHash || cur.txHash,
          lastError: null,
          updatedAt: nowIso,
        };
        const { studentActivityKey, recipientActivityKey } = makeUniquenessKeys(cur);
        tx.set(
          'server_reward_claim_locks',
          sanitizedLockKey,
          updated as unknown as Record<string, unknown>
        );
        tx.set('server_reward_claim_ids', cur.claimId.toLowerCase(), {
          claimId: cur.claimId,
          lockKey: sanitizedLockKey,
          uid: cur.uid,
          confirmed: true,
          txHash: updated.txHash,
          updatedAt: nowIso,
        });
        tx.set('server_reward_student_claims', studentActivityKey, {
          studentUidHash: cur.studentUidHash,
          canonicalActivityId: cur.canonicalActivityId,
          lockKey: sanitizedLockKey,
          confirmed: true,
          updatedAt: nowIso,
        });
        tx.set('server_reward_recipient_claims', recipientActivityKey, {
          recipientEvmAddress: cur.recipientEvmAddress.toLowerCase(),
          canonicalActivityId: cur.canonicalActivityId,
          lockKey: sanitizedLockKey,
          confirmed: true,
          updatedAt: nowIso,
        });
        return updated;
      });
    },

    async reconcileConfirmedLock(params) {
      const sanitizedLockKey = sanitizeFirestoreDocId(params.lockKey);
      return backend.runAtomic(async (tx) => {
        const nowIso = new Date().toISOString();
        const cur = (await tx.get(
          'server_reward_claim_locks',
          sanitizedLockKey
        )) as DurableClaimLockRecord | null;

        const reconciled: DurableClaimLockRecord = cur
          ? {
              ...cur,
              status: 'confirmed_successful',
              txHash: params.txHash || cur.txHash,
              lastError: null,
              updatedAt: nowIso,
            }
          : {
              lockKey: sanitizedLockKey,
              claimId: params.claimId,
              uid: params.uid,
              identityVersion: params.identityVersion,
              studentUidHash: params.studentUidHash,
              canonicalActivityId: params.canonicalActivityId,
              recipientEvmAddress: params.recipientEvmAddress,
              rewardUnits: params.rewardUnits,
              status: 'confirmed_successful',
              txHash: params.txHash,
              attemptCount: 1,
              leaseExpiresAtMs: Date.now(),
              lastError: null,
              createdAt: nowIso,
              updatedAt: nowIso,
            };

        const { studentActivityKey, recipientActivityKey } = makeUniquenessKeys(reconciled);
        tx.set(
          'server_reward_claim_locks',
          sanitizedLockKey,
          reconciled as unknown as Record<string, unknown>
        );
        tx.set('server_reward_claim_ids', params.claimId.toLowerCase(), {
          claimId: params.claimId,
          lockKey: sanitizedLockKey,
          uid: params.uid,
          confirmed: true,
          txHash: params.txHash,
          updatedAt: nowIso,
        });
        tx.set('server_reward_student_claims', studentActivityKey, {
          studentUidHash: params.studentUidHash,
          canonicalActivityId: params.canonicalActivityId,
          lockKey: sanitizedLockKey,
          confirmed: true,
          updatedAt: nowIso,
        });
        tx.set('server_reward_recipient_claims', recipientActivityKey, {
          recipientEvmAddress: params.recipientEvmAddress.toLowerCase(),
          canonicalActivityId: params.canonicalActivityId,
          lockKey: sanitizedLockKey,
          confirmed: true,
          updatedAt: nowIso,
        });
        return reconciled;
      });
    },

    async markTxFailed(lockKey, errorMessage) {
      const sanitizedLockKey = sanitizeFirestoreDocId(lockKey);
      return backend.runAtomic(async (tx) => {
        const cur = (await tx.get(
          'server_reward_claim_locks',
          sanitizedLockKey
        )) as DurableClaimLockRecord | null;
        if (!cur) throw new Error(`Missing claim lock "${sanitizedLockKey}".`);
        if (cur.status === 'confirmed_successful') {
          return cur;
        }
        const updated: DurableClaimLockRecord = {
          ...cur,
          status: 'tx_failed_recoverable',
          lastError: errorMessage.slice(0, 300),
          leaseExpiresAtMs: 0,
          updatedAt: new Date().toISOString(),
        };
        tx.set(
          'server_reward_claim_locks',
          sanitizedLockKey,
          updated as unknown as Record<string, unknown>
        );
        return updated;
      });
    },

    async getLock(lockKey) {
      const sanitizedLockKey = sanitizeFirestoreDocId(lockKey);
      return backend.runAtomic(async (tx) => {
        const doc = await tx.get('server_reward_claim_locks', sanitizedLockKey);
        return (doc as DurableClaimLockRecord | null) || null;
      });
    },
  };
}

/**
 * In-memory single-process backend. NOT durable across restarts and NOT shared across instances.
 */
export function createInMemoryTransactionalBackend(): TransactionalDocBackend {
  const store = new Map<string, { version: number; data: Record<string, unknown> }>();
  let commitMutex = Promise.resolve();

  return {
    async runAtomic<T>(
      fn: (tx: {
        get: (collection: string, docId: string) => Promise<Record<string, unknown> | null>;
        set: (collection: string, docId: string, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const executeAttempt = async (): Promise<T> => {
        const readVersions = new Map<string, number>();
        const stagedWrites = new Map<string, Record<string, unknown>>();
        const txHandle = {
          async get(collection: string, docId: string) {
            const key = `${collection}/${docId}`;
            if (stagedWrites.has(key)) {
              return structuredClone(stagedWrites.get(key)!);
            }
            const cur = store.get(key);
            if (!readVersions.has(key)) {
              readVersions.set(key, cur ? cur.version : 0);
            }
            return cur ? structuredClone(cur.data) : null;
          },
          set(collection: string, docId: string, data: Record<string, unknown>) {
            stagedWrites.set(`${collection}/${docId}`, structuredClone(data));
          },
        };

        const result = await fn(txHandle);

        let release!: () => void;
        const prev = commitMutex;
        commitMutex = new Promise<void>((res) => {
          release = res;
        });
        await prev;

        try {
          if (stagedWrites.size > 0) {
            for (const [k, expectedVer] of readVersions.entries()) {
              const liveVer = store.get(k)?.version ?? 0;
              if (liveVer !== expectedVer) {
                throw new Error('ABORTED_IN_MEMORY_CAS');
              }
            }
            for (const [k, v] of stagedWrites.entries()) {
              const prevVer = store.get(k)?.version ?? 0;
              store.set(k, { version: prevVer + 1, data: v });
            }
          }
          return result;
        } finally {
          release();
        }
      };

      for (let attempt = 1; attempt <= 5; attempt++) {
        try {
          return await executeAttempt();
        } catch (err) {
          if (err instanceof Error && err.message === 'ABORTED_IN_MEMORY_CAS' && attempt < 5) {
            continue;
          }
          throw err;
        }
      }
      throw new Error('In-memory transaction exceeded optimistic concurrency retries.');
    },
  };
}

export function createInMemoryClaimLockStore(): ClaimLockStoreAdapter {
  return createTransactionalClaimLockStore(createInMemoryTransactionalBackend(), 'in_memory');
}

/**
 * Production Firestore-backed atomic claim lock store.
 * Writes strictly to `server_reward_claim_locks`, `server_reward_claim_ids`,
 * `server_reward_student_claims`, and `server_reward_recipient_claims`—all isolated from
 * client access by `firestore.rules` default-deny.
 * Requires GCP IAM `roles/datastore.user` on the runtime service account.
 */
export function createFirestoreClaimLockStore(firestoreDb?: Firestore): ClaimLockStoreAdapter {
  const resolveDb = (): Firestore => {
    if (firestoreDb) return firestoreDb;
    const handle = getAdminFirestoreInstance();
    if (!handle.db) {
      throw new Error(handle.reason || 'Admin Firestore instance is unavailable.');
    }
    return handle.db;
  };

  const firestoreBackend: TransactionalDocBackend = {
    async runAtomic<T>(
      fn: (tx: {
        get: (collection: string, docId: string) => Promise<Record<string, unknown> | null>;
        set: (collection: string, docId: string, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const db = resolveDb();
      return db.runTransaction(async (fsTx) => {
        const pendingReads = new Map<string, Record<string, unknown> | null>();
        const txHandle = {
          async get(collection: string, docId: string) {
            const pathKey = `${collection}/${docId}`;
            if (pendingReads.has(pathKey)) {
              return pendingReads.get(pathKey) || null;
            }
            const ref = db.collection(collection).doc(docId);
            const snap = await fsTx.get(ref);
            const data = snap.exists ? (snap.data() as Record<string, unknown>) : null;
            pendingReads.set(pathKey, data);
            return data;
          },
          set(collection: string, docId: string, data: Record<string, unknown>) {
            const ref = db.collection(collection).doc(docId);
            pendingReads.set(`${collection}/${docId}`, data);
            fsTx.set(ref, data);
          },
        };
        return fn(txHandle);
      });
    },
  };

  return createTransactionalClaimLockStore(firestoreBackend, 'firestore_atomic');
}

/**
 * Hardened 8-step claim issuance coordinator handling:
 * - Pre-deployment & live-flag hard block (403)
 * - Versioned student identity + historical salt rotation duplicate checks
 * - Atomic multi-index locks across wallets, claim IDs, and student/activity pairs
 * - Crash-during-broadcast (expired lease) blockchain reconciliation
 * - DB commit failure AFTER broadcast/confirmation without double-minting
 * - Pending tx polling, reverted tx recovery, revoked issuer, and RPC outage handling
 */
export async function coordinateIdempotentRewardClaim(params: {
  uid: string;
  activityKind: RewardActivityKind;
  activityId: string;
  activityCompletedVerified?: boolean;
  attestationStore?: LearningAttestationStoreAdapter;
  requireServerAttestation?: boolean;
  store: ClaimLockStoreAdapter;
  onChainClaimExists: (claimId: string) => Promise<boolean>;
  onChainStudentActivityClaimed?: (
    studentUidHash: string,
    canonicalActivityId: string
  ) => Promise<boolean>;
  onChainRecipientActivityClaimed?: (
    recipientEvmAddress: string,
    canonicalActivityId: string
  ) => Promise<boolean>;
  isIssuerAuthorized?: () => Promise<boolean>;
  onChainTxStatus: (txHash: string) => Promise<'successful' | 'failed' | 'pending' | 'not_found'>;
  submitClaimTx: (args: {
    claimId: string;
    recipient: string;
    studentUidHash: string;
    canonicalActivityId: string;
    categoryCode: RewardCategoryCode;
    rewardUnits: number;
  }) => Promise<{ txHash: string }>;
  allowPreDeploymentSimulation?: boolean;
  leaseTtlMs?: number;
  nowMs?: () => number;
}) {
  if (!params.allowPreDeploymentSimulation) {
    const cfg = getRewardRegistryConfigStatus();
    if (!cfg.issuerArchitecture.liveIssuanceEnabled) {
      return {
        ok: false as const,
        status: 403,
        error:
          'Live reward claim issuance is disabled pending deployment approval, persistent Firestore IAM, and verified EVM RPC.',
        blockingReasons: cfg.issuerArchitecture.blockingReasons,
      };
    }
  }

  const spec = resolveServerAuthoritativeRewardSpec({
    activityKind: params.activityKind,
    activityId: params.activityId,
  });
  if (!spec.ok) {
    return { ok: false as const, status: 400, error: spec.error };
  }

  // Step 2a: Enforce completion verification (server-attested if required or store supplied)
  if (
    (params.requireServerAttestation || params.attestationStore) &&
    (params.activityKind === 'course_completion' || params.activityKind === 'quiz_completion')
  ) {
    const serverProof = await getVerifiedServerLearningAttestation({
      uid: params.uid,
      canonicalActivityId: spec.canonicalActivityId,
      requiredPassScorePercent: spec.passScorePercent,
      store: params.attestationStore,
    });
    if (!serverProof.verified) {
      return {
        ok: false as const,
        status: 403,
        error: serverProof.reason,
      };
    }
  } else if (!params.activityCompletedVerified) {
    return {
      ok: false as const,
      status: 403,
      error: 'Activity completion has not been verified for this student account.',
    };
  }

  // Step 2b: Active non-stale wallet session & exclusivity lock
  const walletSession = await getWalletSessionForUid(params.uid, false);
  if (
    !walletSession ||
    walletSession.uid !== params.uid ||
    !walletSession.ownershipVerified ||
    !isWalletLockOwnedByUid(
      params.uid,
      walletSession.derivedMeAddress,
      walletSession.derivedEvmAddress
    )
  ) {
    return {
      ok: false as const,
      status: 409,
      error: 'Active verified ME wallet session is missing, stale, or unlocked.',
    };
  }

  // Step 3: Versioned student identity & retained legacy identity hashes
  const activeIdentity = computeVersionedStudentUidHash(params.uid);
  const candidateIdentities = resolveCandidateStudentIdentityHashes(params.uid);
  const claimId = computeDeterministicClaimId(
    activeIdentity.studentUidHash,
    spec.canonicalActivityId
  );
  const lockKey = sanitizeFirestoreDocId(`${params.uid}__${spec.canonicalActivityId}`);

  // Step 4: Reconcile on-chain state & issuer authorization BEFORE any lock mutation
  const checkOnChainConfirmedAcrossVersions = async (): Promise<{
    confirmedOnChain: boolean;
    matchedClaimId: string;
  }> => {
    for (const candidate of candidateIdentities) {
      const candidateClaimId = computeDeterministicClaimId(
        candidate.studentUidHash,
        spec.canonicalActivityId
      );
      if (await params.onChainClaimExists(candidateClaimId)) {
        return { confirmedOnChain: true, matchedClaimId: candidateClaimId };
      }
      if (
        params.onChainStudentActivityClaimed &&
        (await params.onChainStudentActivityClaimed(
          candidate.studentUidHash,
          spec.canonicalActivityId
        ))
      ) {
        return { confirmedOnChain: true, matchedClaimId: candidateClaimId };
      }
    }
    if (
      params.onChainRecipientActivityClaimed &&
      (await params.onChainRecipientActivityClaimed(
        walletSession.derivedEvmAddress,
        spec.canonicalActivityId
      ))
    ) {
      return { confirmedOnChain: true, matchedClaimId: claimId };
    }
    return { confirmedOnChain: false, matchedClaimId: claimId };
  };

  let existingLock: DurableClaimLockRecord | null = null;
  try {
    existingLock = await params.store.getLock(lockKey);
  } catch (err) {
    return {
      ok: false as const,
      status: 503,
      error: `Unable to read durable claim lock store: ${
        err instanceof Error ? err.message : 'Database unavailable'
      }`,
    };
  }

  let onChainCheck: { confirmedOnChain: boolean; matchedClaimId: string };
  try {
    onChainCheck = await checkOnChainConfirmedAcrossVersions();
  } catch (err) {
    return {
      ok: false as const,
      status: 503,
      recoveryAction: 'retry_later_rpc_unavailable' as const,
      error: `Meta Earth EVM RPC unavailable while verifying prior on-chain claims: ${
        err instanceof Error ? err.message : 'RPC error'
      }`,
    };
  }

  // If claim is ALREADY confirmed on-chain, reconcile lock if needed and NEVER issue a second reward
  if (onChainCheck.confirmedOnChain) {
    try {
      const healed = await params.store.reconcileConfirmedLock({
        lockKey,
        claimId: onChainCheck.matchedClaimId,
        uid: params.uid,
        identityVersion: activeIdentity.identityVersion,
        studentUidHash: activeIdentity.studentUidHash,
        canonicalActivityId: spec.canonicalActivityId,
        recipientEvmAddress: walletSession.derivedEvmAddress,
        rewardUnits: spec.rewardUnits,
        txHash: existingLock?.txHash || 'reconciled_from_on_chain_state',
      });
      if (
        existingLock &&
        (existingLock.status === 'tx_submitted_pending' ||
          existingLock.status === 'locked_pending_submit')
      ) {
        return {
          ok: true as const,
          status: 200,
          deduplicated: true,
          record: healed,
        };
      }
      return {
        ok: false as const,
        status: 409,
        error: 'This educational activity claim is already confirmed on-chain.',
        claimId: onChainCheck.matchedClaimId,
        record: healed,
      };
    } catch {
      // Even if DB healing fails, on-chain confirmation STILL strictly blocks re-submission
      return {
        ok: false as const,
        status: 409,
        dbSyncPending: true,
        error:
          'Claim is confirmed on-chain (local lock reconciliation pending). Duplicate issuance blocked.',
        claimId: onChainCheck.matchedClaimId,
      };
    }
  }

  // Step 5: Handle in-flight pending tx & crashed-lease recovery before acquiring lock
  if (existingLock?.status === 'tx_submitted_pending' && existingLock.txHash) {
    let chainState: 'successful' | 'failed' | 'pending' | 'not_found';
    try {
      chainState = await params.onChainTxStatus(existingLock.txHash);
    } catch (err) {
      return {
        ok: false as const,
        status: 503,
        recoveryAction: 'retry_later_rpc_unavailable' as const,
        error: `Unable to reconcile pending transaction hash ${existingLock.txHash}: ${
          err instanceof Error ? err.message : 'RPC unavailable'
        }`,
        record: existingLock,
      };
    }

    if (chainState === 'successful') {
      try {
        const confirmed = await params.store.markTxConfirmed(lockKey, existingLock.txHash);
        return { ok: true as const, status: 200, deduplicated: true, record: confirmed };
      } catch (dbErr) {
        return {
          ok: false as const,
          status: 503,
          onChainConfirmed: true,
          dbSyncPending: true,
          txHash: existingLock.txHash,
          error: `Transaction ${existingLock.txHash} confirmed on-chain, but lock DB commit failed (${
            dbErr instanceof Error ? dbErr.message : 'DB error'
          }). Re-submitting is blocked; next check will reconcile cleanly.`,
          record: existingLock,
        };
      }
    }

    if (chainState === 'pending') {
      return {
        ok: false as const,
        status: 409,
        error:
          'A blockchain claim transaction is already pending confirmation. Duplicate submission blocked.',
        record: existingLock,
      };
    }

    // chainState === 'failed' or 'not_found' AND onChainCheck already proved not minted
    await params.store.markTxFailed(lockKey, `Previous tx status resolved as "${chainState}".`);
  }

  const now = params.nowMs ? params.nowMs() : Date.now();
  if (existingLock?.status === 'locked_pending_submit' && now >= existingLock.leaseExpiresAtMs) {
    // Server crashed before saving txHash AND on-chain reconciliation just proved claim was NOT minted.
    await params.store.markTxFailed(
      lockKey,
      'Recovered expired submission lease after verifying claim was absent on-chain.'
    );
  }

  // Pre-flight issuer authorization check before mutating/attempting broadcast
  if (params.isIssuerAuthorized) {
    try {
      const authorized = await params.isIssuerAuthorized();
      if (!authorized) {
        return {
          ok: false as const,
          status: 503,
          recoveryAction: 'issuer_key_revoked_rotate_signer' as const,
          error:
            'Configured backend reward issuer key is not authorized on EduSphereRewardRegistry. Rotate issuer key before issuing claims.',
        };
      }
    } catch (err) {
      return {
        ok: false as const,
        status: 503,
        recoveryAction: 'retry_later_rpc_unavailable' as const,
        error: `Unable to verify issuer authorization via RPC: ${
          err instanceof Error ? err.message : 'RPC error'
        }`,
      };
    }
  }

  const lockRes = await params.store.acquireLock({
    lockKey,
    claimId,
    uid: params.uid,
    identityVersion: activeIdentity.identityVersion,
    studentUidHash: activeIdentity.studentUidHash,
    canonicalActivityId: spec.canonicalActivityId,
    recipientEvmAddress: walletSession.derivedEvmAddress,
    rewardUnits: spec.rewardUnits,
    leaseTtlMs: params.leaseTtlMs,
    nowMs: now,
  });

  if (!lockRes.acquired) {
    const errorMap: Record<
      Exclude<ClaimLockAcquireResult, { acquired: true }>['reason'],
      string
    > = {
      already_confirmed: 'Reward claim already issued and confirmed.',
      already_in_flight:
        'Reward claim issuance is already in progress for this student and activity.',
      duplicate_claim_id: 'A reward claim with this deterministic claimId already exists or is in flight.',
      duplicate_student_activity:
        'This student account already has a claim or active lock for this educational activity (switching wallets cannot bypass duplicate limits).',
      duplicate_recipient_activity:
        'This recipient wallet address already recorded a claim for this educational activity.',
      stale_lease_requires_reconcile:
        'Previous submission lease expired during concurrent check; retry cleanly to reconcile on-chain state.',
    };
    return {
      ok: false as const,
      status: 409,
      reason: lockRes.reason,
      error: errorMap[lockRes.reason],
      record: lockRes.existing,
    };
  }

  // Step 6: Broadcast transaction (separated cleanly from post-broadcast DB error handling)
  let submittedTxHash: string;
  try {
    const txOut = await params.submitClaimTx({
      claimId,
      recipient: walletSession.derivedEvmAddress,
      studentUidHash: activeIdentity.studentUidHash,
      canonicalActivityId: spec.canonicalActivityId,
      categoryCode: spec.categoryCode,
      rewardUnits: spec.rewardUnits,
    });
    submittedTxHash = txOut.txHash;
  } catch (broadcastErr) {
    const msg =
      broadcastErr instanceof Error ? broadcastErr.message : 'Transaction broadcast failed.';
    // Check if an uncertain timeout actually landed on-chain before marking recoverable failure
    try {
      const uncertainLanded = await checkOnChainConfirmedAcrossVersions();
      if (uncertainLanded.confirmedOnChain) {
        const reconciled = await params.store.reconcileConfirmedLock({
          lockKey,
          claimId: uncertainLanded.matchedClaimId,
          uid: params.uid,
          identityVersion: activeIdentity.identityVersion,
          studentUidHash: activeIdentity.studentUidHash,
          canonicalActivityId: spec.canonicalActivityId,
          recipientEvmAddress: walletSession.derivedEvmAddress,
          rewardUnits: spec.rewardUnits,
          txHash: 'reconciled_after_uncertain_broadcast_error',
        });
        return { ok: true as const, status: 200, deduplicated: true, record: reconciled };
      }
    } catch {
      // keep existing lock error/failed transition below
    }

    const failed = await params.store.markTxFailed(lockKey, msg);
    const isRevoked = /UnauthorizedIssuer|revoked/i.test(msg);
    return {
      ok: false as const,
      status: isRevoked ? 503 : 502,
      recoveryAction: isRevoked
        ? ('issuer_key_revoked_rotate_signer' as const)
        : ('safe_retry_allowed' as const),
      error: msg,
      record: failed,
    };
  }

  // Step 7: Persist txHash immediately (NEVER call markTxFailed if DB fails after tx broadcast!)
  let pendingRecord: DurableClaimLockRecord;
  try {
    pendingRecord = await params.store.markTxSubmitted(lockKey, submittedTxHash);
  } catch (dbSubmitErr) {
    // CRITICAL SAFETY INVARIANT: Tx was already broadcast! Check receipt if possible, NEVER mark tx_failed_recoverable!
    return {
      ok: false as const,
      status: 503,
      dbSyncPending: true,
      txHash: submittedTxHash,
      error: `Transaction ${submittedTxHash} was submitted to the network, but persisting txHash failed (${
        dbSubmitErr instanceof Error ? dbSubmitErr.message : 'DB error'
      }). Re-issuance is blocked; reconcile via on-chain state.`,
    };
  }

  // Step 8: Poll receipt & reconcile confirmed or reverted state
  let postStatus: 'successful' | 'failed' | 'pending' | 'not_found';
  try {
    postStatus = await params.onChainTxStatus(submittedTxHash);
  } catch {
    return {
      ok: true as const,
      status: 202,
      deduplicated: false,
      record: pendingRecord,
    };
  }

  if (postStatus === 'successful') {
    try {
      const confirmed = await params.store.markTxConfirmed(lockKey, submittedTxHash);
      return { ok: true as const, status: 200, deduplicated: false, record: confirmed };
    } catch (dbConfirmErr) {
      // CRITICAL: On-chain tx SUCCEEDED, only the DB confirmation update failed!
      // Keep status in tx_submitted_pending (with txHash preserved), NEVER mark tx_failed_recoverable!
      return {
        ok: false as const,
        status: 503,
        onChainConfirmed: true,
        dbSyncPending: true,
        txHash: submittedTxHash,
        error: `Transaction ${submittedTxHash} confirmed on-chain, but database confirmation failed (${
          dbConfirmErr instanceof Error ? dbConfirmErr.message : 'DB write error'
        }). Second mint is permanently prevented.`,
        record: pendingRecord,
      };
    }
  }

  if (postStatus === 'failed') {
    // Double-check on-chain claim is genuinely absent before marking failed
    try {
      const doubleCheck = await checkOnChainConfirmedAcrossVersions();
      if (doubleCheck.confirmedOnChain) {
        const confirmed = await params.store.markTxConfirmed(lockKey, submittedTxHash);
        return { ok: true as const, status: 200, deduplicated: true, record: confirmed };
      }
    } catch {
      // cannot verify absence safely; retain tx_submitted_pending
      return {
        ok: true as const,
        status: 202,
        deduplicated: false,
        record: pendingRecord,
      };
    }

    const failed = await params.store.markTxFailed(lockKey, 'On-chain receipt returned failure.');
    return {
      ok: false as const,
      status: 502,
      recoveryAction: 'safe_retry_allowed' as const,
      error: 'Submitted transaction reverted on-chain and is marked safely recoverable.',
      record: failed,
    };
  }

  return {
    ok: true as const,
    status: 202,
    deduplicated: false,
    record: pendingRecord,
  };
}

export async function verifyOnChainRewardClaim(claimIdInput: string) {
  const cleaned = String(claimIdInput || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(cleaned)) {
    return {
      ok: false,
      deployed: false,
      verified: false,
      status: 'invalid_claim_id' as const,
      error: 'Invalid claimId format. Expected a 32-byte 0x-prefixed hex hash.',
      checkedAt: new Date().toISOString(),
    };
  }

  const status = getRewardRegistryConfigStatus();
  const evmRpcUrl = resolveOptionalHttpsUrl(process.env.ME_EVM_RPC_URL);
  if (!status.deployed || !status.contractAddress || !evmRpcUrl) {
    return {
      ok: true,
      deployed: Boolean(status.deployed),
      verified: false,
      status: 'contract_not_deployed' as const,
      claimId: cleaned,
      contractAddress: status.contractAddress,
      message:
        'EduSphereRewardRegistry has not been deployed yet or ME_EVM_RPC_URL is not configured. No on-chain claims exist until deployment is approved.',
      checkedAt: new Date().toISOString(),
    };
  }

  const artifact = loadCompiledArtifact();
  if (!artifact?.abi) {
    return {
      ok: false,
      deployed: true,
      verified: false,
      status: 'artifact_missing' as const,
      error: 'Compiled contract ABI artifact is missing.',
      checkedAt: new Date().toISOString(),
    };
  }

  try {
    const provider = new ethers.JsonRpcProvider(evmRpcUrl, ME_EVM_CHAIN_ID, {
      staticNetwork: true,
    });
    const contract = new ethers.Contract(status.contractAddress, artifact.abi, provider);
    const [exists, claim] = await contract.verifyClaim(cleaned);

    if (!exists) {
      return {
        ok: true,
        deployed: true,
        verified: false,
        status: 'not_found' as const,
        claimId: cleaned,
        contractAddress: status.contractAddress,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: true,
      deployed: true,
      verified: true,
      status: 'verified' as const,
      claimId: cleaned,
      contractAddress: status.contractAddress,
      claim: {
        claimId: claim.claimId,
        recipient: claim.recipient,
        studentUidHash: claim.studentUidHash,
        activityId: claim.activityId,
        category: Number(claim.category),
        rewardUnits: Number(claim.rewardUnits),
        issuer: claim.issuer,
        claimedAt: new Date(Number(claim.claimedAt) * 1000).toISOString(),
      },
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      deployed: true,
      verified: false,
      status: 'network_unavailable' as const,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to query EduSphereRewardRegistry on Meta Earth EVM RPC.',
      checkedAt: new Date().toISOString(),
    };
  }
}
