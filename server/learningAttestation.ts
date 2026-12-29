import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';
import { resolveProjectRoot } from './appPaths.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Per-process preview fallback secret when LEARNING_ATTESTATION_SECRET is unset.
// Live on-chain issuance strictly requires durable secret management + Firestore IAM.
const EPHEMERAL_ATTESTATION_SECRET = crypto.randomBytes(32).toString('hex');

// Default attestation lifetime before expiry enforcement (12 hours).
export const DEFAULT_ATTESTATION_TTL_MS = 12 * 60 * 60 * 1000;

export type LearningAssessmentType = 'course_assessment' | 'practice_quiz';

export interface ServerAttestedLearningRecord {
  attestationId: string;
  attestationVersion: 1;
  uid: string;
  assessmentType: LearningAssessmentType;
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
  completedLessonsCount: number;
  requiredLessonsCount: number;
  verifiedAt: string;
  expiresAt: string;
  nonce: string;
  source: 'server_graded_assessment';
  attestationSignature: string;
  durablePersisted: boolean;
}

export interface LearningAttestationStoreAdapter {
  readonly kind: 'in_memory' | 'firestore_atomic';
  savePassedAttestation(
    record: Omit<ServerAttestedLearningRecord, 'durablePersisted'>
  ): Promise<ServerAttestedLearningRecord>;
  getAttestation(
    uid: string,
    canonicalActivityId: string
  ): Promise<ServerAttestedLearningRecord | null>;
}

export interface ConsumedAttestationNonceStore {
  has(nonceKey: string, nowMs?: number): boolean;
  consume(nonceKey: string, expiresAtMs: number, nowMs?: number): void;
}

export function createInMemoryConsumedNonceStore(maxEntries = 5000): ConsumedAttestationNonceStore {
  const consumed = new Map<string, number>();

  const prune = (nowMs: number) => {
    for (const [key, exp] of consumed.entries()) {
      if (exp <= nowMs) {
        consumed.delete(key);
      }
    }
    while (consumed.size > maxEntries) {
      const oldestKey = consumed.keys().next().value;
      if (oldestKey === undefined) break;
      consumed.delete(oldestKey);
    }
  };

  return {
    has(nonceKey: string, nowMs = Date.now()): boolean {
      const exp = consumed.get(nonceKey);
      if (exp === undefined) return false;
      if (exp <= nowMs) {
        consumed.delete(nonceKey);
        return false;
      }
      return true;
    },
    consume(nonceKey: string, expiresAtMs: number, nowMs = Date.now()): void {
      prune(nowMs);
      consumed.set(nonceKey, expiresAtMs);
    },
  };
}

const defaultSessionNonceStore = createInMemoryConsumedNonceStore();

function getAttestationSecret(): { configured: boolean; key: string } {
  const envKey = String(process.env.LEARNING_ATTESTATION_SECRET || '').trim();
  if (envKey.length >= 32) {
    return { configured: true, key: envKey };
  }
  return { configured: false, key: EPHEMERAL_ATTESTATION_SECRET };
}

export function isDurableAttestationSecretConfigured(): boolean {
  return getAttestationSecret().configured;
}

function buildAttestationCanonicalPayload(
  record: Omit<ServerAttestedLearningRecord, 'attestationSignature' | 'durablePersisted'>
): string {
  return [
    `v=${record.attestationVersion}`,
    `id=${record.attestationId}`,
    `uid=${record.uid}`,
    `type=${record.assessmentType}`,
    `kind=${record.activityKind}`,
    `act=${record.canonicalActivityId}`,
    `cat=${record.catalogActivityId}`,
    `title=${record.title}`,
    `correct=${record.correctCount}`,
    `total=${record.totalQuestions}`,
    `score=${record.scorePercent}`,
    `passMark=${record.passScorePercent}`,
    `passed=${record.passed ? '1' : '0'}`,
    `units=${record.serverAuthoritativeRewardUnits}`,
    `doneLessons=${record.completedLessonsCount}`,
    `reqLessons=${record.requiredLessonsCount}`,
    `at=${record.verifiedAt}`,
    `exp=${record.expiresAt}`,
    `nonce=${record.nonce}`,
    `src=${record.source}`,
  ].join('|');
}

export function signLearningAttestationRecord(
  record: Omit<ServerAttestedLearningRecord, 'attestationSignature' | 'durablePersisted'>
): string {
  const { key } = getAttestationSecret();
  return crypto
    .createHmac('sha256', key)
    .update(buildAttestationCanonicalPayload(record), 'utf8')
    .digest('hex');
}

export function verifyLearningAttestationSignature(
  record: ServerAttestedLearningRecord
): boolean {
  if (
    !record ||
    typeof record !== 'object' ||
    record.attestationVersion !== 1 ||
    typeof record.nonce !== 'string' ||
    !/^[0-9a-f]{32,64}$/i.test(record.nonce) ||
    typeof record.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(record.expiresAt)) ||
    typeof record.attestationSignature !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(record.attestationSignature)
  ) {
    return false;
  }
  const {
    attestationSignature: _sig,
    durablePersisted: _durable,
    ...unsigned
  } = record;
  const expectedHex = signLearningAttestationRecord(unsigned);
  const actualBuf = Buffer.from(record.attestationSignature, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function sanitizeFirestoreDocId(raw: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (cleaned.length <= 160 && cleaned.length >= 1) {
    return cleaned;
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function loadFirebaseAdminProjectMeta(): {
  projectId: string | null;
  databaseId: string;
} {
  try {
    const cfgPath = path.resolve(resolveProjectRoot(__dirname), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      return {
        projectId: parsed.projectId || null,
        databaseId: parsed.firestoreDatabaseId || '(default)',
      };
    }
  } catch {
    // ignore missing/unreadable local config
  }
  return {
    projectId: String(process.env.VITE_FIREBASE_PROJECT_ID || '').trim() || null,
    databaseId: String(process.env.VITE_FIREBASE_DATABASE_ID || '').trim() || '(default)',
  };
}

export function getAdminFirestoreInstance(): {
  db: Firestore | null;
  projectId: string | null;
  databaseId: string;
  reason?: string;
} {
  const meta = loadFirebaseAdminProjectMeta();
  if (!meta.projectId) {
    return {
      db: null,
      projectId: null,
      databaseId: meta.databaseId,
      reason: 'Firebase projectId is not configured for Admin SDK.',
    };
  }
  try {
    const app = getApps().length ? getApp() : initializeApp({ projectId: meta.projectId });
    const db =
      meta.databaseId && meta.databaseId !== '(default)'
        ? getFirestore(app, meta.databaseId)
        : getFirestore(app);
    return {
      db,
      projectId: meta.projectId,
      databaseId: meta.databaseId,
    };
  } catch (err) {
    return {
      db: null,
      projectId: meta.projectId,
      databaseId: meta.databaseId,
      reason: err instanceof Error ? err.message : 'Unable to initialize Admin Firestore.',
    };
  }
}

export function createInMemoryLearningAttestationStore(): LearningAttestationStoreAdapter {
  const records = new Map<string, ServerAttestedLearningRecord>();

  return {
    kind: 'in_memory',
    async savePassedAttestation(unsignedOrSigned) {
      const key = sanitizeFirestoreDocId(`${unsignedOrSigned.uid}__${unsignedOrSigned.canonicalActivityId}`);
      const existing = records.get(key);
      if (existing && verifyLearningAttestationSignature(existing) && existing.passed) {
        if (unsignedOrSigned.scorePercent <= existing.scorePercent) {
          return existing;
        }
      }
      const persisted: ServerAttestedLearningRecord = {
        ...unsignedOrSigned,
        durablePersisted: false,
      };
      records.set(key, persisted);
      return persisted;
    },
    async getAttestation(uid, canonicalActivityId) {
      const key = sanitizeFirestoreDocId(`${uid}__${canonicalActivityId}`);
      const found = records.get(key);
      return found || null;
    },
  };
}

/**
 * Firestore-backed atomic transaction store for server-attested learning completion.
 * Writes strictly to `server_learning_attestations/{docId}`, which is protected from
 * all client reads/writes by the global default-deny clause in `firestore.rules`.
 * Requires GCP IAM `roles/datastore.user` on the backend runtime service account.
 */
export function createFirestoreLearningAttestationStore(
  firestoreDb?: Firestore
): LearningAttestationStoreAdapter {
  const resolveDb = (): Firestore => {
    if (firestoreDb) return firestoreDb;
    const handle = getAdminFirestoreInstance();
    if (!handle.db) {
      throw new Error(handle.reason || 'Admin Firestore instance unavailable.');
    }
    return handle.db;
  };

  return {
    kind: 'firestore_atomic',
    async savePassedAttestation(record) {
      const db = resolveDb();
      const docId = sanitizeFirestoreDocId(`${record.uid}__${record.canonicalActivityId}`);
      const ref = db.collection('server_learning_attestations').doc(docId);

      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          const existing = snap.data() as ServerAttestedLearningRecord;
          if (
            existing &&
            existing.passed &&
            verifyLearningAttestationSignature(existing) &&
            record.scorePercent <= existing.scorePercent
          ) {
            return { ...existing, durablePersisted: true };
          }
        }
        const saved: ServerAttestedLearningRecord = {
          ...record,
          durablePersisted: true,
        };
        tx.set(ref, saved);
        return saved;
      });
    },
    async getAttestation(uid, canonicalActivityId) {
      const db = resolveDb();
      const docId = sanitizeFirestoreDocId(`${uid}__${canonicalActivityId}`);
      const snap = await db.collection('server_learning_attestations').doc(docId).get();
      if (!snap.exists) return null;
      const data = snap.data() as ServerAttestedLearningRecord;
      return { ...data, durablePersisted: true };
    },
  };
}

const defaultSessionAttestationStore = createInMemoryLearningAttestationStore();

export function getActiveLearningAttestationPersistenceMode(): {
  mode: 'firestore_atomic' | 'in_memory_session_only';
  persistentEnabled: boolean;
  durableSecretConfigured: boolean;
  blocker: string | null;
} {
  const persistentEnabled =
    String(process.env.PERSISTENT_ME_WALLET_STORAGE_ENABLED || '').toLowerCase() === 'true';
  const durableSecretConfigured = isDurableAttestationSecretConfigured();

  if (!persistentEnabled) {
    return {
      mode: 'in_memory_session_only',
      persistentEnabled: false,
      durableSecretConfigured,
      blocker:
        'Backend Firestore writes require GCP IAM roles/datastore.user and PERSISTENT_ME_WALLET_STORAGE_ENABLED=true.',
    };
  }

  return {
    mode: 'firestore_atomic',
    persistentEnabled: true,
    durableSecretConfigured,
    blocker: null,
  };
}

export async function submitAndAttestLearningAssessment(params: {
  uid: string;
  assessmentType: LearningAssessmentType;
  activityId: string;
  answers: unknown;
  completedLessonIds?: unknown;
  store?: LearningAttestationStoreAdapter;
  nowMs?: number;
  ttlMs?: number;
}): Promise<
  | {
      ok: true;
      status: 200;
      scorePercent: number;
      correctCount: number;
      totalQuestions: number;
      passScorePercent: number;
      passed: boolean;
      questionResults: Record<string, boolean>;
      canonicalActivityId: string;
      attestation: ServerAttestedLearningRecord | null;
      persistenceMode: 'firestore_atomic' | 'in_memory_session_only';
    }
  | { ok: false; status: number; error: string }
> {
  const cleanedUid = String(params.uid || '').trim();
  if (!cleanedUid) {
    return { ok: false, status: 401, error: 'Authenticated Firebase user UID is required.' };
  }

  if (
    params.assessmentType !== 'course_assessment' &&
    params.assessmentType !== 'practice_quiz'
  ) {
    return { ok: false, status: 400, error: 'Unsupported learning assessment type.' };
  }

  if (!params.answers || typeof params.answers !== 'object' || Array.isArray(params.answers)) {
    return { ok: false, status: 400, error: 'Submitted answers must be a key-value map of question IDs to selected option indices.' };
  }

  const submittedAnswers = params.answers as Record<string, unknown>;
  const cleanedActivityId = String(params.activityId || '').trim();
  if (!cleanedActivityId) {
    return { ok: false, status: 400, error: 'Course or quiz identifier is required.' };
  }

  let canonicalActivityId = '';
  let catalogActivityId = '';
  let title = '';
  let passScorePercent = 0;
  let serverAuthoritativeRewardUnits = 0;
  let questions: Array<{ id: string; options: string[]; correctIndex: number }> = [];
  let requiredLessonsCount = 0;
  let completedLessonsCount = 0;

  if (params.assessmentType === 'course_assessment') {
    const course = LEARNING_COURSES.find((c) => c.id === cleanedActivityId);
    if (!course) {
      return { ok: false, status: 404, error: `Unknown EduSphere course "${cleanedActivityId}".` };
    }
    canonicalActivityId = `course:${course.id}`;
    catalogActivityId = course.id;
    title = course.title;
    passScorePercent = course.passScorePercent;
    serverAuthoritativeRewardUnits = course.rewardEdu;
    questions = course.quiz;
    requiredLessonsCount = course.lessons.length;

    if (Array.isArray(params.completedLessonIds)) {
      const validLessonIds = new Set(course.lessons.map((l) => l.id));
      const uniqueCompleted = new Set<string>();
      for (const item of params.completedLessonIds) {
        if (typeof item === 'string' && validLessonIds.has(item)) {
          uniqueCompleted.add(item);
        }
      }
      completedLessonsCount = uniqueCompleted.size;
    }
  } else {
    const quiz = PRACTICE_QUIZZES.find((q) => q.id === cleanedActivityId);
    if (!quiz) {
      return { ok: false, status: 404, error: `Unknown EduSphere practice quiz "${cleanedActivityId}".` };
    }
    canonicalActivityId = `quiz:${quiz.id}`;
    catalogActivityId = quiz.id;
    title = quiz.title;
    passScorePercent = quiz.passScorePercent;
    serverAuthoritativeRewardUnits = quiz.rewardEdu;
    questions = quiz.questions;
  }

  if (questions.length === 0) {
    return { ok: false, status: 500, error: 'Assessment definition contains no questions.' };
  }

  // Strictly validate and grade every answer on the server using the official catalog
  let correctCount = 0;
  const questionResults: Record<string, boolean> = {};

  for (const q of questions) {
    if (!Object.prototype.hasOwnProperty.call(submittedAnswers, q.id)) {
      return {
        ok: false,
        status: 400,
        error: `Missing answer for question "${q.id}". Complete all ${questions.length} questions before submitting.`,
      };
    }
    const rawPick = submittedAnswers[q.id];
    if (
      typeof rawPick !== 'number' ||
      !Number.isInteger(rawPick) ||
      rawPick < 0 ||
      rawPick >= q.options.length
    ) {
      return {
        ok: false,
        status: 400,
        error: `Invalid answer choice for question "${q.id}".`,
      };
    }
    const isCorrect = rawPick === q.correctIndex;
    questionResults[q.id] = isCorrect;
    if (isCorrect) {
      correctCount += 1;
    }
  }

  const totalQuestions = questions.length;
  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  const passed = scorePercent >= passScorePercent;

  const persistenceInfo = getActiveLearningAttestationPersistenceMode();
  const activeStore =
    params.store ||
    (persistenceInfo.persistentEnabled
      ? createFirestoreLearningAttestationStore()
      : defaultSessionAttestationStore);

  let responseAttestation: ServerAttestedLearningRecord | null = null;
  if (passed) {
    const issuedAtMs =
      typeof params.nowMs === 'number' && Number.isFinite(params.nowMs) ? params.nowMs : Date.now();
    const effectiveTtlMs =
      typeof params.ttlMs === 'number' && Number.isFinite(params.ttlMs) && params.ttlMs > 0
        ? params.ttlMs
        : DEFAULT_ATTESTATION_TTL_MS;

    const attestationId = sanitizeFirestoreDocId(`${cleanedUid}__${canonicalActivityId}`);
    const unsignedPayload: Omit<
      ServerAttestedLearningRecord,
      'attestationSignature' | 'durablePersisted'
    > = {
      attestationId,
      attestationVersion: 1,
      uid: cleanedUid,
      assessmentType: params.assessmentType,
      activityKind:
        params.assessmentType === 'course_assessment' ? 'course_completion' : 'quiz_completion',
      canonicalActivityId,
      catalogActivityId,
      title,
      correctCount,
      totalQuestions,
      scorePercent,
      passScorePercent,
      passed: true,
      serverAuthoritativeRewardUnits,
      completedLessonsCount,
      requiredLessonsCount,
      verifiedAt: new Date(issuedAtMs).toISOString(),
      expiresAt: new Date(issuedAtMs + effectiveTtlMs).toISOString(),
      nonce: crypto.randomBytes(16).toString('hex'),
      source: 'server_graded_assessment',
    };
    const attestationSignature = signLearningAttestationRecord(unsignedPayload);
    const signedRecord = {
      ...unsignedPayload,
      attestationSignature,
    };
    try {
      const saved = await activeStore.savePassedAttestation(signedRecord);
      // Always issue this submission's unique signed attestation (with fresh nonce) to the caller
      // while preserving highest-score durability inside activeStore.
      responseAttestation = {
        ...signedRecord,
        durablePersisted: saved.durablePersisted,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to persist server attestation.';
      return {
        ok: false,
        status: 503,
        error: `Assessment graded (${scorePercent}%), but durable server attestation storage failed (${msg}).`,
      };
    }
  }

  return {
    ok: true,
    status: 200,
    scorePercent,
    correctCount,
    totalQuestions,
    passScorePercent,
    passed,
    questionResults,
    canonicalActivityId,
    attestation: responseAttestation,
    persistenceMode:
      activeStore.kind === 'firestore_atomic' ? 'firestore_atomic' : 'in_memory_session_only',
  };
}

export type AttestationRejectionCode =
  | 'unauthenticated'
  | 'malformed_record'
  | 'invalid_signature'
  | 'uid_mismatch'
  | 'activity_mismatch'
  | 'catalog_mismatch'
  | 'not_passed'
  | 'threshold_not_met'
  | 'invalid_expiry'
  | 'expired'
  | 'replayed_attestation';

export function verifySubmittedLearningAttestation(params: {
  record: unknown;
  expectedUid: string;
  expectedCanonicalActivityId?: string;
  expectedPassScorePercent?: number;
  nowMs?: number;
  consumeNonce?: boolean;
  nonceStore?: ConsumedAttestationNonceStore;
}):
  | {
      ok: true;
      status: 200;
      record: ServerAttestedLearningRecord;
      authority: 'server_hmac_sha256';
      persistenceMode: 'firestore_atomic' | 'in_memory_session_only';
    }
  | {
      ok: false;
      status: number;
      code: AttestationRejectionCode;
      error: string;
    } {
  const cleanedUid = String(params.expectedUid || '').trim();
  if (!cleanedUid) {
    return {
      ok: false,
      status: 401,
      code: 'unauthenticated',
      error: 'Authenticated user UID is required to verify a learning attestation.',
    };
  }

  const raw = params.record;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      status: 400,
      code: 'malformed_record',
      error: 'Attestation payload must be a structured object.',
    };
  }

  const candidate = raw as ServerAttestedLearningRecord;

  // Cryptographic HMAC-SHA256 verification using server-only secret + constant-time compare
  if (!verifyLearningAttestationSignature(candidate)) {
    return {
      ok: false,
      status: 403,
      code: 'invalid_signature',
      error: 'Cryptographic HMAC-SHA256 signature verification failed (tampered or forged attestation).',
    };
  }

  if (candidate.uid !== cleanedUid) {
    return {
      ok: false,
      status: 403,
      code: 'uid_mismatch',
      error: 'Attestation user ID does not match the authenticated session UID.',
    };
  }

  if (
    params.expectedCanonicalActivityId &&
    candidate.canonicalActivityId !== params.expectedCanonicalActivityId
  ) {
    return {
      ok: false,
      status: 403,
      code: 'activity_mismatch',
      error: `Attestation activity ID mismatch: expected "${params.expectedCanonicalActivityId}", received "${candidate.canonicalActivityId}".`,
    };
  }

  // Cross-check against authoritative catalog parameters
  if (candidate.assessmentType === 'course_assessment') {
    const course = LEARNING_COURSES.find((c) => c.id === candidate.catalogActivityId);
    if (
      !course ||
      candidate.canonicalActivityId !== `course:${course.id}` ||
      candidate.activityKind !== 'course_completion' ||
      candidate.passScorePercent !== course.passScorePercent ||
      candidate.serverAuthoritativeRewardUnits !== course.rewardEdu
    ) {
      return {
        ok: false,
        status: 403,
        code: 'catalog_mismatch',
        error: 'Course attestation fields do not match the authoritative EduSphere catalog.',
      };
    }
  } else if (candidate.assessmentType === 'practice_quiz') {
    const quiz = PRACTICE_QUIZZES.find((q) => q.id === candidate.catalogActivityId);
    if (
      !quiz ||
      candidate.canonicalActivityId !== `quiz:${quiz.id}` ||
      candidate.activityKind !== 'quiz_completion' ||
      candidate.passScorePercent !== quiz.passScorePercent ||
      candidate.serverAuthoritativeRewardUnits !== quiz.rewardEdu
    ) {
      return {
        ok: false,
        status: 403,
        code: 'catalog_mismatch',
        error: 'Practice quiz attestation fields do not match the authoritative EduSphere catalog.',
      };
    }
  } else {
    return {
      ok: false,
      status: 403,
      code: 'catalog_mismatch',
      error: 'Unsupported assessment type in attestation record.',
    };
  }

  if (!candidate.passed || candidate.scorePercent < candidate.passScorePercent) {
    return {
      ok: false,
      status: 403,
      code: 'not_passed',
      error: 'Attestation record does not represent a passing assessment score.',
    };
  }

  if (
    typeof params.expectedPassScorePercent === 'number' &&
    candidate.scorePercent < params.expectedPassScorePercent
  ) {
    return {
      ok: false,
      status: 403,
      code: 'threshold_not_met',
      error: `Attested score (${candidate.scorePercent}%) does not satisfy required threshold (${params.expectedPassScorePercent}%).`,
    };
  }

  const nowMs =
    typeof params.nowMs === 'number' && Number.isFinite(params.nowMs) ? params.nowMs : Date.now();
  const issuedMs = Date.parse(candidate.verifiedAt);
  const expMs = Date.parse(candidate.expiresAt);
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expMs) || expMs <= issuedMs) {
    return {
      ok: false,
      status: 403,
      code: 'invalid_expiry',
      error: 'Attestation contains invalid issuance or expiration timestamps.',
    };
  }

  if (nowMs > expMs) {
    return {
      ok: false,
      status: 403,
      code: 'expired',
      error: 'Learning attestation has expired. Please re-submit the assessment for a fresh server attestation.',
    };
  }

  const nonceStore = params.nonceStore || defaultSessionNonceStore;
  const nonceKey = sanitizeFirestoreDocId(`${candidate.uid}__${candidate.attestationId}__${candidate.nonce}`);
  if (nonceStore.has(nonceKey, nowMs)) {
    return {
      ok: false,
      status: 409,
      code: 'replayed_attestation',
      error: 'This learning attestation nonce has already been verified and cannot be replayed.',
    };
  }

  if (params.consumeNonce !== false) {
    nonceStore.consume(nonceKey, expMs, nowMs);
  }

  return {
    ok: true,
    status: 200,
    record: candidate,
    authority: 'server_hmac_sha256',
    persistenceMode: getActiveLearningAttestationPersistenceMode().mode,
  };
}

export async function getVerifiedServerLearningAttestation(params: {
  uid: string;
  canonicalActivityId: string;
  requiredPassScorePercent: number;
  store?: LearningAttestationStoreAdapter;
  nowMs?: number;
}): Promise<{
  verified: boolean;
  reason: string;
  record: ServerAttestedLearningRecord | null;
}> {
  const cleanedUid = String(params.uid || '').trim();
  if (!cleanedUid) {
    return { verified: false, reason: 'Missing student UID.', record: null };
  }

  const persistenceInfo = getActiveLearningAttestationPersistenceMode();
  const activeStore =
    params.store ||
    (persistenceInfo.persistentEnabled
      ? createFirestoreLearningAttestationStore()
      : defaultSessionAttestationStore);

  let record: ServerAttestedLearningRecord | null = null;
  try {
    record = await activeStore.getAttestation(cleanedUid, params.canonicalActivityId);
  } catch (err) {
    return {
      verified: false,
      reason: `Unable to read server learning attestation store: ${
        err instanceof Error ? err.message : 'Firestore IAM roles/datastore.user required.'
      }`,
      record: null,
    };
  }

  if (!record) {
    return {
      verified: false,
      reason: `No server-attested grading record found for "${params.canonicalActivityId}". Complete and submit the assessment through the verified backend grading endpoint.`,
      record: null,
    };
  }

  if (!verifyLearningAttestationSignature(record)) {
    return {
      verified: false,
      reason: 'Learning attestation HMAC integrity signature verification failed (tampered or invalidated session secret).',
      record: null,
    };
  }

  if (record.uid !== cleanedUid || record.canonicalActivityId !== params.canonicalActivityId) {
    return {
      verified: false,
      reason: 'Learning attestation ownership or activity identifier mismatch.',
      record: null,
    };
  }

  const nowMs =
    typeof params.nowMs === 'number' && Number.isFinite(params.nowMs) ? params.nowMs : Date.now();
  const expMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expMs) || nowMs > expMs) {
    return {
      verified: false,
      reason: 'Server learning attestation has expired. Re-submit the assessment to obtain a fresh attestation.',
      record: null,
    };
  }

  if (!record.passed || record.scorePercent < params.requiredPassScorePercent) {
    return {
      verified: false,
      reason: `Server-attested score (${record.scorePercent}%) does not meet pass threshold (${params.requiredPassScorePercent}%).`,
      record: null,
    };
  }

  return {
    verified: true,
    reason: `Server-attested learning completion verified (${record.scorePercent}% >= ${params.requiredPassScorePercent}%, HMAC-signed ${record.durablePersisted ? 'Firestore durable' : 'session-verified'}).`,
    record,
  };
}
