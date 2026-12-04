import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../src/data/learningData';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Per-process preview fallback secret when LEARNING_ATTESTATION_SECRET is unset.
// Live on-chain issuance strictly requires durable secret management + Firestore IAM.
const EPHEMERAL_ATTESTATION_SECRET = crypto.randomBytes(32).toString('hex');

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
    `kind=${record.activityKind}`,
    `act=${record.canonicalActivityId}`,
    `score=${record.scorePercent}`,
    `passMark=${record.passScorePercent}`,
    `passed=${record.passed ? '1' : '0'}`,
    `units=${record.serverAuthoritativeRewardUnits}`,
    `at=${record.verifiedAt}`,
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
    const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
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

  let savedAttestation: ServerAttestedLearningRecord | null = null;
  if (passed) {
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
      verifiedAt: new Date().toISOString(),
      source: 'server_graded_assessment',
    };
    const attestationSignature = signLearningAttestationRecord(unsignedPayload);
    try {
      savedAttestation = await activeStore.savePassedAttestation({
        ...unsignedPayload,
        attestationSignature,
      });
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
    attestation: savedAttestation,
    persistenceMode:
      activeStore.kind === 'firestore_atomic' ? 'firestore_atomic' : 'in_memory_session_only',
  };
}

export async function getVerifiedServerLearningAttestation(params: {
  uid: string;
  canonicalActivityId: string;
  requiredPassScorePercent: number;
  store?: LearningAttestationStoreAdapter;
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
