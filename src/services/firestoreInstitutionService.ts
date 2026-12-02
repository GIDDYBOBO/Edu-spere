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
  updateDoc,
  writeBatch,
  runTransaction,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, isFirebaseConfigured, OperationType, handleFirestoreError } from '../lib/firebase';
import { ensureEduWalletExists } from './eduRewardsService';
import {
  Institution,
  UserProfile,
  UserRole,
  RoleInvite,
  AuditLog,
  VerificationStatus,
  VerificationRecord,
  Course,
  Review,
  SourceReference,
  AdmissionInfo,
  PublicStudentProfile,
  RegistrarAccessRequest,
  InstitutionChangeProposal,
  SharedResourceItem,
  StudyCommunity,
  CommunityPost,
  CommunityReply,
} from '../types';

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'oluwatg@gmail.com';

function tsToIso(val: unknown): string {
  if (!val) return '';
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof (val as { toDate?: () => Date })?.toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return '';
}

function clampStr(val: string | undefined | null, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const trimmed = String(val).trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function generateInstitutionSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 140);
  return base.length >= 2 ? base : `institution-${Date.now()}`;
}

function sanitizeSourceRef(ref?: SourceReference): SourceReference | undefined {
  if (!ref || !ref.name?.trim()) return undefined;
  const out: SourceReference = { name: ref.name.trim().slice(0, 240) };
  if (ref.url?.trim()) out.url = ref.url.trim().slice(0, 300);
  if (ref.verificationDate?.trim()) out.verificationDate = ref.verificationDate.trim().slice(0, 32);
  if (ref.publisher?.trim()) out.publisher = ref.publisher.trim().slice(0, 160);
  return out;
}

function sanitizeAdmissionInfo(info?: AdmissionInfo): AdmissionInfo | undefined {
  if (!info) return undefined;
  const out: AdmissionInfo = {
    academicSession: (info.academicSession || '2025/2026').trim().slice(0, 32),
    generalCutOffMark: Number(info.generalCutOffMark || 160),
    guidelines: (info.guidelines || 'Admission subject to JAMB CAPS & institution screening.').trim().slice(0, 2500),
  };
  if (info.postUtmeFeeNaira !== undefined && !Number.isNaN(Number(info.postUtmeFeeNaira))) {
    out.postUtmeFeeNaira = Number(info.postUtmeFeeNaira);
  }
  if (info.applicationDeadline?.trim()) out.applicationDeadline = info.applicationDeadline.trim().slice(0, 64);
  if (info.postUtmeExamDate?.trim()) out.postUtmeExamDate = info.postUtmeExamDate.trim().slice(0, 64);
  if (info.admissionPortalUrl?.trim()) out.admissionPortalUrl = info.admissionPortalUrl.trim().slice(0, 300);
  if (info.directEntryInfo?.trim()) out.directEntryInfo = info.directEntryInfo.trim().slice(0, 1000);
  return out;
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

function mapDocToInstitution(id: string, data: Record<string, any>): Institution {
  const createdAtIso = tsToIso(data.createdAt);
  const updatedAtIso = tsToIso(data.updatedAt);

  return {
    id: data.id || id,
    slug: data.slug || id,
    name: data.name || 'Unnamed Institution',
    commonName: data.commonName || undefined,
    acronym: data.acronym || '',
    category: data.category || 'university',
    level: data.level || 'federal_university',
    ownership: data.ownership || 'Federal',
    state: data.state || 'FCT Abuja',
    lga: data.lga || '',
    city: data.city || '',
    address: data.address || '',
    establishmentYear: Number(data.establishmentYear || 1960),
    motto: data.motto || '',
    websiteUrl: data.websiteUrl || '',
    email: data.email || '',
    phone: data.phone || '',
    logoUrl: data.logoUrl || undefined,
    coverImageUrl: data.coverImageUrl || undefined,
    verificationStatus: data.verificationStatus || 'draft',
    publicationStatus: data.publicationStatus || (data.isArchived ? 'archived' : 'unpublished'),
    verifiedAt: data.verifiedAt || undefined,
    verifiedBy: data.verifiedBy || undefined,
    verifiedByName: data.verifiedByName || undefined,
    verificationNotes: data.verificationNotes || undefined,
    publishedAt: data.publishedAt || undefined,
    publishedBy: data.publishedBy || undefined,
    publishedByName: data.publishedByName || undefined,
    archivedAt: data.archivedAt || undefined,
    archivedBy: data.archivedBy || undefined,
    isArchived: Boolean(data.isArchived),
    createdAt: createdAtIso ? createdAtIso.split('T')[0] : data.lastUpdated || undefined,
    createdBy: data.createdBy || undefined,
    createdByName: data.createdByName || undefined,
    updatedBy: data.updatedBy || undefined,
    updatedByName: data.updatedByName || undefined,
    chancellorOrPrincipal: data.chancellorOrPrincipal || undefined,
    studentPopulationRange: data.studentPopulationRange || undefined,
    academicStaffCount: data.academicStaffCount !== undefined ? Number(data.academicStaffCount) : undefined,
    accreditationBody: data.accreditationBody || 'National Universities Commission (NUC)',
    accreditationStatus: data.accreditationStatus || undefined,
    accreditationReference: data.accreditationReference || undefined,
    nationalRanking: data.nationalRanking !== undefined ? Number(data.nationalRanking) : undefined,
    schoolFeesRange: data.schoolFeesRange || undefined,
    description: data.description || '',
    isFeatured: Boolean(data.isFeatured),
    sourceReference: data.sourceReference || undefined,
    formerNames: Array.isArray(data.formerNames) ? data.formerNames : undefined,
    successorName: data.successorName || undefined,
    isHistorical: Boolean(data.isHistorical),
    operationalStatusNote: data.operationalStatusNote || undefined,
    faculties: Array.isArray(data.faculties) ? data.faculties : undefined,
    admissionInfo: data.admissionInfo || undefined,
    facilities: Array.isArray(data.facilities) ? data.facilities : undefined,
    reviews: Array.isArray(data.reviews) ? data.reviews : undefined,
    lastUpdated: data.lastUpdated || (updatedAtIso ? updatedAtIso.split('T')[0] : new Date().toISOString().split('T')[0]),
  };
}

function buildAuditEntry(
  logId: string,
  actor: UserProfile,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  return {
    id: logId,
    actorUid: actor.id.slice(0, 128),
    actorEmail: (actor.email || 'admin@edusphere.ng').slice(0, 180),
    actorName: (actor.fullName || 'Administrator').slice(0, 120),
    actorRole: actor.role,
    action: action.slice(0, 80),
    entityType: entityType.slice(0, 40),
    entityId: entityId.slice(0, 128),
    details: details.slice(0, 1000),
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    createdAt: serverTimestamp(),
  };
}

// ------------------------------------------------------------
// AUTH & USER PROFILE SYNC (Google OAuth + Role Invites)
// ------------------------------------------------------------

export async function syncGoogleUserProfile(firebaseUser: FirebaseUser): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const emailLower = (firebaseUser.email || '').toLowerCase();
  const displayName = (firebaseUser.displayName || emailLower.split('@')[0] || 'EduSphere User').slice(0, 120);
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  let profileData: UserProfile;

  const isBootstrapAdmin =
    emailLower === BOOTSTRAP_SUPER_ADMIN_EMAIL && firebaseUser.emailVerified;

  if (!existingSnap.exists()) {
    const initialRole: UserRole = isBootstrapAdmin ? 'super_admin' : 'student';

    try {
      await setDoc(userRef, {
        uid,
        fullName: displayName,
        email: emailLower,
        role: initialRole,
        savedInstitutionIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }

    profileData = {
      id: uid,
      fullName: displayName,
      email: emailLower,
      role: initialRole,
      savedInstitutionIds: [],
    };
  } else {
    const data = existingSnap.data();
    const resolvedRole: UserRole = isBootstrapAdmin
      ? 'super_admin'
      : (data.role || 'student');

    if (isBootstrapAdmin && data.role !== 'super_admin') {
      try {
        await updateDoc(userRef, {
          role: 'super_admin',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Bootstrap super_admin profile repair notice:', err);
      }
    }

    profileData = {
      id: uid,
      fullName: data.fullName || displayName,
      email: data.email || emailLower,
      role: resolvedRole,
      stateOfOrigin: data.stateOfOrigin || undefined,
      institutionId: data.institutionId || undefined,
      academicStatus: data.academicStatus || undefined,
      schoolName: data.schoolName || undefined,
      courseOfStudy: data.courseOfStudy || undefined,
      studyLevelOrGradYear: data.studyLevelOrGradYear || undefined,
      bio: data.bio || undefined,
      phone: data.phone || undefined,
      publicFields: data.publicFields || {
        showCourse: true,
        showLevelOrYear: true,
        showStateOfOrigin: true,
        showBio: true,
        showEmail: false,
      },
      appliedInviteId: data.appliedInviteId || undefined,
      savedInstitutionIds: Array.isArray(data.savedInstitutionIds) ? data.savedInstitutionIds : [],
    };
  }

  // Check if a Super Admin provisioned a pending RoleInvite for this Google email
  if (!isBootstrapAdmin && emailLower && firebaseUser.emailVerified) {
    try {
      const inviteQuery = query(
        collection(db, 'role_invites'),
        where('email', '==', emailLower),
        where('status', '==', 'pending'),
        limit(1)
      );
      const inviteSnap = await getDocs(inviteQuery);
      if (!inviteSnap.empty) {
        const inviteDoc = inviteSnap.docs[0];
        const inviteData = inviteDoc.data();
        const batch = writeBatch(db);

        const userUpdate: Record<string, any> = {
          role: inviteData.role,
          appliedInviteId: inviteDoc.id,
          updatedAt: serverTimestamp(),
        };
        if (inviteData.institutionId) {
          userUpdate.institutionId = inviteData.institutionId;
        }

        batch.update(userRef, userUpdate);
        batch.update(doc(db, 'role_invites', inviteDoc.id), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        profileData = {
          ...profileData,
          role: inviteData.role as UserRole,
          institutionId: inviteData.institutionId || profileData.institutionId,
          appliedInviteId: inviteDoc.id,
        };
      }
    } catch (err) {
      // Do not fail login if invite check hits permission boundary; surface in console
      console.warn('Role invite check notice:', err);
    }
  }

  // Ensure Edu Token wallet exists for this user on sign-in
  try {
    await ensureEduWalletExists(uid);
  } catch (err) {
    console.warn('Edu wallet initialization notice:', err);
  }

  return profileData;
}

export async function listUsersFromFirestore(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        fullName: data.fullName || 'User',
        email: data.email || '',
        role: data.role || 'student',
        stateOfOrigin: data.stateOfOrigin || undefined,
        institutionId: data.institutionId || undefined,
        academicStatus: data.academicStatus || undefined,
        schoolName: data.schoolName || undefined,
        courseOfStudy: data.courseOfStudy || undefined,
        studyLevelOrGradYear: data.studyLevelOrGradYear || undefined,
        bio: data.bio || undefined,
        phone: data.phone || undefined,
        publicFields: data.publicFields || undefined,
        appliedInviteId: data.appliedInviteId || undefined,
        savedInstitutionIds: Array.isArray(data.savedInstitutionIds) ? data.savedInstitutionIds : [],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function saveUserProfileAndPublicProjection(
  uid: string,
  updates: {
    fullName: string;
    email: string;
    academicStatus: UserProfile['academicStatus'];
    schoolName: string;
    institutionId?: string;
    courseOfStudy?: string;
    studyLevelOrGradYear?: string;
    stateOfOrigin?: string;
    bio?: string;
    phone?: string;
    publicFields: NonNullable<UserProfile['publicFields']>;
  }
): Promise<void> {
  const cleanName = updates.fullName.trim().slice(0, 120) || 'EduSphere Member';
  const cleanSchool = updates.schoolName.trim().slice(0, 200);
  if (cleanSchool.length < 2) {
    throw new Error('Please enter or select your school attended / attending (at least 2 characters).');
  }

  const userRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'public_profiles', uid);

  const userUpdate: Record<string, any> = stripUndefinedDeep({
    fullName: cleanName,
    academicStatus: updates.academicStatus || 'Student',
    schoolName: cleanSchool,
    courseOfStudy: clampStr(updates.courseOfStudy, 160) ?? '',
    studyLevelOrGradYear: clampStr(updates.studyLevelOrGradYear, 64) ?? '',
    stateOfOrigin: clampStr(updates.stateOfOrigin, 64) ?? '',
    bio: clampStr(updates.bio, 600) ?? '',
    phone: clampStr(updates.phone, 40) ?? '',
    publicFields: {
      showCourse: Boolean(updates.publicFields.showCourse),
      showLevelOrYear: Boolean(updates.publicFields.showLevelOrYear),
      showStateOfOrigin: Boolean(updates.publicFields.showStateOfOrigin),
      showBio: Boolean(updates.publicFields.showBio),
      showEmail: Boolean(updates.publicFields.showEmail),
    },
    updatedAt: serverTimestamp(),
  });

  // School attended/attending is ALWAYS public on /public_profiles/{uid}; other details obey toggles
  const publicDoc: Record<string, any> = stripUndefinedDeep({
    uid,
    fullName: cleanName,
    academicStatus: updates.academicStatus || 'Student',
    schoolName: cleanSchool,
    institutionId: clampStr(updates.institutionId, 128),
    courseOfStudy: updates.publicFields.showCourse ? clampStr(updates.courseOfStudy, 160) : undefined,
    studyLevelOrGradYear: updates.publicFields.showLevelOrYear
      ? clampStr(updates.studyLevelOrGradYear, 64)
      : undefined,
    stateOfOrigin: updates.publicFields.showStateOfOrigin
      ? clampStr(updates.stateOfOrigin, 64)
      : undefined,
    bio: updates.publicFields.showBio ? clampStr(updates.bio, 600) : undefined,
    email: updates.publicFields.showEmail ? clampStr(updates.email, 180) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.update(userRef, userUpdate);
    batch.set(publicRef, publicDoc);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function fetchPublicProfilesForSchool(
  schoolName: string,
  institutionId?: string
): Promise<PublicStudentProfile[]> {
  try {
    const mapDoc = (d: any): PublicStudentProfile => {
      const data = d.data();
      return {
        uid: data.uid || d.id,
        fullName: data.fullName || 'Student',
        academicStatus: data.academicStatus || undefined,
        schoolName: data.schoolName || schoolName,
        institutionId: data.institutionId || undefined,
        courseOfStudy: data.courseOfStudy || undefined,
        studyLevelOrGradYear: data.studyLevelOrGradYear || undefined,
        stateOfOrigin: data.stateOfOrigin || undefined,
        bio: data.bio || undefined,
        email: data.email || undefined,
        updatedAt: tsToIso(data.updatedAt),
      };
    };

    const queries = [
      getDocs(
        query(
          collection(db, 'public_profiles'),
          where('schoolName', '==', schoolName.slice(0, 200)),
          limit(30)
        )
      ),
    ];
    if (institutionId?.trim()) {
      queries.push(
        getDocs(
          query(
            collection(db, 'public_profiles'),
            where('institutionId', '==', institutionId.trim().slice(0, 128)),
            limit(30)
          )
        )
      );
    }

    const snaps = await Promise.all(queries);
    const merged = new Map<string, PublicStudentProfile>();
    for (const snap of snaps) {
      for (const d of snap.docs) {
        const profile = mapDoc(d);
        if (!merged.has(profile.uid)) {
          merged.set(profile.uid, profile);
        }
      }
    }
    return Array.from(merged.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'public_profiles');
  }
}

export async function listRoleInvitesFromFirestore(): Promise<RoleInvite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'role_invites'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: data.email,
        role: data.role,
        institutionId: data.institutionId || undefined,
        status: data.status || 'pending',
        createdBy: data.createdBy,
        createdByName: data.createdByName,
        createdAt: tsToIso(data.createdAt).split('T')[0],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'role_invites');
  }
}

export async function createRoleInviteInFirestore(
  email: string,
  role: UserRole,
  institutionId: string | undefined,
  actor: UserProfile
): Promise<RoleInvite> {
  const normalizedEmail = email.trim().toLowerCase();
  const inviteRef = doc(collection(db, 'role_invites'));
  const logRef = doc(collection(db, 'audit_logs'));

  const payload: Record<string, any> = {
    email: normalizedEmail.slice(0, 180),
    role,
    status: 'pending',
    createdBy: actor.id,
    createdByName: (actor.fullName || 'Super Admin').slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (institutionId?.trim()) {
    payload.institutionId = institutionId.trim().slice(0, 128);
  }

  try {
    const batch = writeBatch(db);
    batch.set(inviteRef, payload);
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'ROLE_INVITE_CREATED',
        'RoleInvite',
        inviteRef.id,
        `Provisioned role invite "${role}" for ${normalizedEmail}${institutionId ? ` (Institution: ${institutionId})` : ''}.`
      )
    );
    await batch.commit();

    return {
      id: inviteRef.id,
      email: normalizedEmail,
      role,
      institutionId: payload.institutionId,
      status: 'pending',
      createdBy: actor.id,
      createdByName: actor.fullName,
      createdAt: new Date().toISOString().split('T')[0],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `role_invites/${inviteRef.id}`);
  }
}

export async function updateUserRoleInFirestore(
  targetUid: string,
  newRole: UserRole,
  actor: UserProfile,
  institutionId?: string
): Promise<void> {
  const userRef = doc(db, 'users', targetUid);
  const logRef = doc(collection(db, 'audit_logs'));

  const updatePayload: Record<string, any> = {
    role: newRole,
    updatedAt: serverTimestamp(),
  };
  if (institutionId?.trim()) {
    updatePayload.institutionId = institutionId.trim().slice(0, 128);
  }

  try {
    const batch = writeBatch(db);
    batch.update(userRef, updatePayload);
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'UPDATE_USER_ROLE',
        'UserProfile',
        targetUid,
        `Assigned role "${newRole}" to user account ${targetUid}.`
      )
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function updateUserWatchlistInFirestore(
  uid: string,
  savedInstitutionIds: string[]
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      savedInstitutionIds: savedInstitutionIds.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ------------------------------------------------------------
// INSTITUTIONS QUERIES & CRUD + WORKFLOW
// ------------------------------------------------------------

export async function fetchPublishedInstitutionsFromFirestore(): Promise<Institution[]> {
  try {
    const q = query(
      collection(db, 'institutions'),
      where('publicationStatus', '==', 'published'),
      where('isArchived', '==', false)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToInstitution(d.id, d.data()))
      .sort((a, b) => (a.nationalRanking || 999) - (b.nationalRanking || 999));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institutions');
  }
}

export async function fetchAllInstitutionsForAdminFromFirestore(): Promise<Institution[]> {
  try {
    const snap = await getDocs(query(collection(db, 'institutions'), orderBy('updatedAt', 'desc')));
    return snap.docs.map((d) => mapDocToInstitution(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institutions');
  }
}

export async function fetchVerificationHistoryForInstitution(
  institutionId: string
): Promise<VerificationRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'institutions', institutionId, 'verification_records'),
        orderBy('createdAt', 'desc'),
        limit(30)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        institutionId: data.institutionId || institutionId,
        status: data.status,
        reviewerName: data.reviewerName || 'Administrator',
        reviewerEmail: data.reviewerEmail || undefined,
        sourceUsed: data.sourceUsed || 'Not specified',
        notes: data.notes || undefined,
        timestamp: data.timestamp || tsToIso(data.createdAt).replace('T', ' ').substring(0, 19),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `institutions/${institutionId}/verification_records`);
  }
}

export async function fetchInstitutionBySlugOrIdFromFirestore(
  slugOrId: string,
  canViewUnpublished: boolean
): Promise<Institution | null> {
  const cleaned = slugOrId.trim();
  if (!cleaned) return null;

  try {
    if (canViewUnpublished) {
      const qBySlug = query(collection(db, 'institutions'), where('slug', '==', cleaned), limit(1));
      const slugSnap = await getDocs(qBySlug);
      if (!slugSnap.empty) {
        const d = slugSnap.docs[0];
        return mapDocToInstitution(d.id, d.data());
      }
      if (/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
        const docSnap = await getDoc(doc(db, 'institutions', cleaned));
        if (docSnap.exists()) {
          return mapDocToInstitution(docSnap.id, docSnap.data());
        }
      }
      return null;
    }

    // Public query must always match security rule constraints
    const qPubSlug = query(
      collection(db, 'institutions'),
      where('slug', '==', cleaned),
      where('publicationStatus', '==', 'published'),
      where('isArchived', '==', false),
      limit(1)
    );
    const pubSnap = await getDocs(qPubSlug);
    if (!pubSnap.empty) {
      const d = pubSnap.docs[0];
      return mapDocToInstitution(d.id, d.data());
    }

    if (/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
      const qPubId = query(
        collection(db, 'institutions'),
        where('id', '==', cleaned),
        where('publicationStatus', '==', 'published'),
        where('isArchived', '==', false),
        limit(1)
      );
      const idSnap = await getDocs(qPubId);
      if (!idSnap.empty) {
        const d = idSnap.docs[0];
        return mapDocToInstitution(d.id, d.data());
      }
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `institutions/${cleaned}`);
  }
}

export async function createInstitutionInFirestore(
  inst: Omit<Institution, 'id' | 'slug' | 'lastUpdated' | 'publicationStatus'>,
  actor: UserProfile
): Promise<Institution> {
  const name = (inst.name || '').trim().slice(0, 200);
  if (name.length < 2) {
    throw new Error('Institution name must be at least 2 characters.');
  }

  const slug = generateInstitutionSlug(name);

  // Prevent duplicate institution records by checking slug index + existing name
  const slugRef = doc(db, 'institution_slugs', slug);
  try {
    const existingSlug = await getDoc(slugRef);
    if (existingSlug.exists()) {
      throw new Error(`Duplicate institution detected: "${name}" already exists in the database registry.`);
    }
  } catch (err: any) {
    if (err?.message?.includes('Duplicate institution detected')) throw err;
    handleFirestoreError(err, OperationType.GET, `institution_slugs/${slug}`);
  }

  const instRef = doc(collection(db, 'institutions'));
  const logRef = doc(collection(db, 'audit_logs'));
  const todayDate = new Date().toISOString().split('T')[0];

  const initialVerification: VerificationStatus =
    inst.verificationStatus === 'pending_verification' ? 'pending_verification' : 'draft';

  const rawDoc: Record<string, any> = stripUndefinedDeep({
    id: instRef.id,
    slug,
    name,
    commonName: clampStr(inst.commonName, 160),
    acronym: clampStr(inst.acronym, 40),
    category: inst.category,
    level: inst.level,
    ownership: inst.ownership,
    state: (inst.state || 'FCT Abuja').trim().slice(0, 64),
    lga: clampStr(inst.lga, 100),
    city: (inst.city || inst.state || 'Abuja').trim().slice(0, 100),
    address: clampStr(inst.address, 300),
    establishmentYear: Number(inst.establishmentYear || new Date().getFullYear()),
    motto: clampStr(inst.motto, 240),
    websiteUrl: clampStr(inst.websiteUrl, 300),
    email: clampStr(inst.email, 180),
    phone: clampStr(inst.phone, 64),
    logoUrl: clampStr(inst.logoUrl, 500),
    coverImageUrl: clampStr(inst.coverImageUrl, 500),
    description: (inst.description || '').trim().slice(0, 5000),
    accreditationBody: (inst.accreditationBody || 'Pending Regulatory Review').trim().slice(0, 160),
    accreditationStatus: clampStr(inst.accreditationStatus, 160),
    accreditationReference: clampStr(inst.accreditationReference, 160),
    verificationStatus: initialVerification,
    publicationStatus: 'unpublished',
    isArchived: false,
    chancellorOrPrincipal: clampStr(inst.chancellorOrPrincipal, 160),
    studentPopulationRange: clampStr(inst.studentPopulationRange, 100),
    academicStaffCount: inst.academicStaffCount !== undefined ? Number(inst.academicStaffCount) : undefined,
    nationalRanking: inst.nationalRanking !== undefined ? Number(inst.nationalRanking) : undefined,
    schoolFeesRange: clampStr(inst.schoolFeesRange, 200),
    sourceReference: sanitizeSourceRef(inst.sourceReference),
    admissionInfo: sanitizeAdmissionInfo(inst.admissionInfo),
    formerNames: inst.formerNames?.slice(0, 20),
    successorName: clampStr(inst.successorName, 200),
    isHistorical: inst.isHistorical !== undefined ? Boolean(inst.isHistorical) : undefined,
    isFeatured: false,
    operationalStatusNote: clampStr(inst.operationalStatusNote, 1000),
    createdBy: actor.id.slice(0, 128),
    createdByName: (actor.fullName || 'Administrator').slice(0, 120),
    updatedBy: actor.id.slice(0, 128),
    updatedByName: (actor.fullName || 'Administrator').slice(0, 120),
    lastUpdated: todayDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(instRef, rawDoc);
    batch.set(slugRef, {
      institutionId: instRef.id,
      name,
      createdBy: actor.id.slice(0, 128),
      createdAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'Institution created',
        'Institution',
        instRef.id,
        `Created "${name}" (${rawDoc.state}, ${rawDoc.ownership}) with ID ${instRef.id} as ${initialVerification} / unpublished.`
      )
    );
    if (initialVerification === 'pending_verification') {
      const verRef = doc(collection(db, 'institutions', instRef.id, 'verification_records'));
      const reqLogRef = doc(collection(db, 'audit_logs'));
      const effectiveSource =
        (inst.sourceReference?.name || inst.accreditationBody || 'Submitted at Registration').slice(0, 240);
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      batch.set(verRef, {
        id: verRef.id,
        institutionId: instRef.id,
        status: 'pending_verification',
        reviewerUid: actor.id.slice(0, 128),
        reviewerName: (actor.fullName || 'Administrator').slice(0, 120),
        reviewerEmail: (actor.email || '').slice(0, 180),
        sourceUsed: effectiveSource,
        notes: 'Submitted for verification during initial registration.',
        timestamp: nowStr,
        createdAt: serverTimestamp(),
      });
      batch.set(
        reqLogRef,
        buildAuditEntry(
          reqLogRef.id,
          actor,
          'Verification requested',
          'Institution',
          instRef.id,
          `Submitted "${name}" (${instRef.id}) for verification review. Source: ${effectiveSource}.`
        )
      );
    }
    await batch.commit();

    const savedSnap = await getDoc(instRef);
    return savedSnap.exists()
      ? mapDocToInstitution(savedSnap.id, savedSnap.data())
      : mapDocToInstitution(instRef.id, rawDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institutions/${instRef.id}`);
  }
}

export async function updateInstitutionInFirestore(
  id: string,
  updates: Partial<Institution>,
  actor: UserProfile,
  changesSummary?: string
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const logRef = doc(collection(db, 'audit_logs'));
  const todayDate = new Date().toISOString().split('T')[0];

  const payload: Record<string, any> = {
    updatedBy: actor.id.slice(0, 128),
    updatedByName: (actor.fullName || 'Administrator').slice(0, 120),
    lastUpdated: todayDate,
    updatedAt: serverTimestamp(),
  };

  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 200);
  if (updates.commonName !== undefined) {
    const v = clampStr(updates.commonName, 160);
    if (v) payload.commonName = v;
  }
  if (updates.acronym !== undefined) {
    const v = clampStr(updates.acronym, 40);
    if (v !== undefined) payload.acronym = v;
  }
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.level !== undefined) payload.level = updates.level;
  if (updates.ownership !== undefined) payload.ownership = updates.ownership;
  if (updates.state !== undefined) payload.state = updates.state.trim().slice(0, 64);
  if (updates.lga !== undefined) payload.lga = updates.lga.trim().slice(0, 100);
  if (updates.city !== undefined) payload.city = updates.city.trim().slice(0, 100);
  if (updates.address !== undefined) payload.address = updates.address.trim().slice(0, 300);
  if (updates.establishmentYear !== undefined) payload.establishmentYear = Number(updates.establishmentYear);
  if (updates.motto !== undefined) payload.motto = updates.motto.trim().slice(0, 240);
  if (updates.websiteUrl !== undefined) payload.websiteUrl = updates.websiteUrl.trim().slice(0, 300);
  if (updates.email !== undefined) payload.email = updates.email.trim().slice(0, 180);
  if (updates.phone !== undefined) payload.phone = updates.phone.trim().slice(0, 64);
  if (updates.logoUrl !== undefined && updates.logoUrl.trim()) payload.logoUrl = updates.logoUrl.trim().slice(0, 500);
  if (updates.coverImageUrl !== undefined && updates.coverImageUrl.trim()) payload.coverImageUrl = updates.coverImageUrl.trim().slice(0, 500);
  if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 5000);
  if (updates.accreditationBody !== undefined) payload.accreditationBody = updates.accreditationBody.trim().slice(0, 160);
  if (updates.accreditationStatus !== undefined && updates.accreditationStatus.trim()) {
    payload.accreditationStatus = updates.accreditationStatus.trim().slice(0, 160);
  }
  if (updates.accreditationReference !== undefined && updates.accreditationReference.trim()) {
    payload.accreditationReference = updates.accreditationReference.trim().slice(0, 160);
  }
  if (updates.chancellorOrPrincipal !== undefined && updates.chancellorOrPrincipal.trim()) {
    payload.chancellorOrPrincipal = updates.chancellorOrPrincipal.trim().slice(0, 160);
  }
  if (updates.studentPopulationRange !== undefined && updates.studentPopulationRange.trim()) {
    payload.studentPopulationRange = updates.studentPopulationRange.trim().slice(0, 100);
  }
  if (updates.schoolFeesRange !== undefined && updates.schoolFeesRange.trim()) {
    payload.schoolFeesRange = updates.schoolFeesRange.trim().slice(0, 200);
  }
  if (updates.sourceReference) {
    const cleanRef = sanitizeSourceRef(updates.sourceReference);
    if (cleanRef) payload.sourceReference = cleanRef;
  }
  if (updates.admissionInfo) {
    const cleanAdm = sanitizeAdmissionInfo(updates.admissionInfo);
    if (cleanAdm) payload.admissionInfo = cleanAdm;
  }
  if (updates.faculties !== undefined) payload.faculties = stripUndefinedDeep(updates.faculties.slice(0, 50));
  if (updates.facilities !== undefined) payload.facilities = stripUndefinedDeep(updates.facilities.slice(0, 50));

  try {
    const batch = writeBatch(db);
    batch.update(instRef, payload);
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'Institution edited',
        'Institution',
        id,
        changesSummary || `Updated institution profile and contact details for ID ${id}.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function submitForVerificationInFirestore(
  id: string,
  sourceUsed: string | undefined,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const verRef = doc(collection(db, 'institutions', id, 'verification_records'));
  const logRef = doc(collection(db, 'audit_logs'));
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.split('T')[0];

  const effectiveSource = (sourceUsed?.trim() || 'Submitted by Institutional Administrator').slice(0, 240);

  try {
    const batch = writeBatch(db);
    batch.update(instRef, {
      verificationStatus: 'pending_verification',
      sourceReference: { name: effectiveSource },
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Administrator').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    batch.set(verRef, {
      id: verRef.id,
      institutionId: id,
      status: 'pending_verification',
      reviewerUid: actor.id.slice(0, 128),
      reviewerName: (actor.fullName || 'Administrator').slice(0, 120),
      reviewerEmail: (actor.email || '').slice(0, 180),
      sourceUsed: effectiveSource,
      notes: 'Submitted for verification review.',
      timestamp: nowIso.replace('T', ' ').substring(0, 19),
      createdAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'Verification requested',
        'Institution',
        id,
        `Submitted institution (${id}) for verification review. Source: ${effectiveSource}.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function verifyInstitutionInFirestore(
  id: string,
  newStatus: VerificationStatus,
  sourceUsed: string,
  notes: string | undefined,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const verRef = doc(collection(db, 'institutions', id, 'verification_records'));
  const logRef = doc(collection(db, 'audit_logs'));
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.split('T')[0];

  const effectiveSource = (sourceUsed.trim() || 'Federal Ministry / NUC / NBTE / NCCE Official Registry').slice(0, 240);

  const curSnap = await getDoc(instRef);
  if (!curSnap.exists()) {
    throw new Error('Institution not found.');
  }
  const currentPub = curSnap.data().publicationStatus || 'unpublished';
  const nextPub = newStatus === 'rejected' || newStatus === 'draft' ? 'unpublished' : currentPub;

  const updateFields: Record<string, any> = {
    verificationStatus: newStatus,
    publicationStatus: nextPub,
    verifiedBy: actor.id.slice(0, 128),
    verifiedByName: (actor.fullName || 'Verification Admin').slice(0, 120),
    verifiedAt: nowIso,
    sourceReference: {
      name: effectiveSource,
      verificationDate: todayDate,
    },
    updatedBy: actor.id.slice(0, 128),
    updatedByName: (actor.fullName || 'Verification Admin').slice(0, 120),
    lastUpdated: todayDate,
    updatedAt: serverTimestamp(),
  };
  if (notes?.trim()) {
    updateFields.verificationNotes = notes.trim().slice(0, 1000);
  }

  const auditAction =
    newStatus === 'verified'
      ? 'Institution approved'
      : newStatus === 'rejected'
      ? 'Institution rejected'
      : `Verification status: ${newStatus}`;

  try {
    const batch = writeBatch(db);
    batch.update(instRef, updateFields);
    batch.set(
      verRef,
      stripUndefinedDeep({
        id: verRef.id,
        institutionId: id,
        status: newStatus,
        reviewerUid: actor.id.slice(0, 128),
        reviewerName: (actor.fullName || 'Verification Admin').slice(0, 120),
        reviewerEmail: clampStr(actor.email, 180),
        sourceUsed: effectiveSource,
        notes: clampStr(notes, 1000),
        timestamp: nowIso.replace('T', ' ').substring(0, 19),
        createdAt: serverTimestamp(),
      })
    );
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        auditAction,
        'Institution',
        id,
        `Verification decision "${newStatus}" using source "${effectiveSource}". ${notes ? `Notes: ${notes}` : ''}`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function publishInstitutionInFirestore(
  id: string,
  institutionName: string,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const logRef = doc(collection(db, 'audit_logs'));
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.split('T')[0];

  try {
    const batch = writeBatch(db);
    batch.update(instRef, {
      publicationStatus: 'published',
      isArchived: false,
      publishedBy: actor.id.slice(0, 128),
      publishedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      publishedAt: nowIso,
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'Institution published',
        'Institution',
        id,
        `Published "${institutionName}" (${id}) to public Explore Schools directory.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function unpublishInstitutionInFirestore(
  id: string,
  institutionName: string,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const logRef = doc(collection(db, 'audit_logs'));
  const todayDate = new Date().toISOString().split('T')[0];

  try {
    const batch = writeBatch(db);
    batch.update(instRef, {
      publicationStatus: 'unpublished',
      isArchived: false,
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'Institution unpublished',
        'Institution',
        id,
        `Unpublished "${institutionName}" (${id}) from public directory visibility.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function archiveInstitutionInFirestore(
  id: string,
  institutionName: string,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const logRef = doc(collection(db, 'audit_logs'));
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.split('T')[0];

  try {
    const batch = writeBatch(db);
    batch.update(instRef, {
      publicationStatus: 'archived',
      isArchived: true,
      archivedBy: actor.id.slice(0, 128),
      archivedAt: nowIso,
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'INSTITUTION_ARCHIVED',
        'Institution',
        id,
        `Archived "${institutionName}" (${id}); hidden from public view.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function restoreInstitutionInFirestore(
  id: string,
  institutionName: string,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', id);
  const logRef = doc(collection(db, 'audit_logs'));
  const todayDate = new Date().toISOString().split('T')[0];

  try {
    const batch = writeBatch(db);
    batch.update(instRef, {
      publicationStatus: 'unpublished',
      isArchived: false,
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'INSTITUTION_RESTORED',
        'Institution',
        id,
        `Restored "${institutionName}" (${id}) from archive as unpublished.`
      )
    );
    await batch.commit();

    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${id}`);
  }
}

export async function addCourseToInstitutionInFirestore(
  inst: Institution,
  facultyName: string,
  departmentName: string,
  courseData: Omit<Course, 'id' | 'institutionId'>,
  actor: UserProfile
): Promise<Institution> {
  const newCourse: Course = stripUndefinedDeep({
    ...courseData,
    id: `crs-${Date.now()}`,
    institutionId: inst.id,
  });

  const existingFaculties = inst.faculties ? JSON.parse(JSON.stringify(inst.faculties)) : [];
  const facIndex = existingFaculties.findIndex(
    (f: any) => f.name.toLowerCase() === facultyName.trim().toLowerCase()
  );

  if (facIndex === -1) {
    existingFaculties.push({
      id: `fac-${Date.now()}`,
      name: facultyName.trim(),
      departments: [
        {
          id: `dept-${Date.now()}`,
          name: departmentName.trim(),
          courses: [newCourse],
        },
      ],
    });
  } else {
    const targetFac = { ...existingFaculties[facIndex] };
    const depts = [...targetFac.departments];
    const deptIndex = depts.findIndex(
      (d: any) => d.name.toLowerCase() === departmentName.trim().toLowerCase()
    );
    if (deptIndex === -1) {
      depts.push({
        id: `dept-${Date.now()}`,
        name: departmentName.trim(),
        courses: [newCourse],
      });
    } else {
      depts[deptIndex] = {
        ...depts[deptIndex],
        courses: [...depts[deptIndex].courses, newCourse],
      };
    }
    targetFac.departments = depts;
    existingFaculties[facIndex] = targetFac;
  }

  return updateInstitutionInFirestore(
    inst.id,
    { faculties: existingFaculties },
    actor,
    `Added ${courseData.degreeType} ${courseData.name} under ${facultyName} -> ${departmentName}`
  );
}

export async function addReviewToInstitutionInFirestore(
  inst: Institution,
  reviewData: Omit<Review, 'id' | 'date'>,
  actor: UserProfile
): Promise<Institution> {
  const instRef = doc(db, 'institutions', inst.id);
  const newReview: Review = {
    ...reviewData,
    id: `rev-${Date.now()}`,
    date: new Date().toISOString().split('T')[0],
  };
  const nextReviews = [newReview, ...(inst.reviews || [])].slice(0, 200);
  const todayDate = new Date().toISOString().split('T')[0];

  try {
    await updateDoc(instRef, {
      reviews: stripUndefinedDeep(nextReviews),
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Verified User').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(instRef);
    return mapDocToInstitution(updatedSnap.id, updatedSnap.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${inst.id}`);
  }
}

export async function fetchAuditLogsFromFirestore(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        actorEmail: data.actorEmail || '',
        actorName: data.actorName || undefined,
        actorRole: data.actorRole || 'super_admin',
        action: data.action || '',
        entityType: data.entityType || 'Institution',
        entityId: data.entityId || '',
        details: data.details || '',
        timestamp:
          data.timestamp ||
          tsToIso(data.createdAt).replace('T', ' ').substring(0, 19),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}

// ------------------------------------------------------------
// SUPER ADMIN EXPLICIT DATABASE SEEDING UTILITY
// ------------------------------------------------------------
export async function seedBaselineInstitutionsToFirestore(
  baselineInstitutions: Institution[],
  actor: UserProfile
): Promise<number> {
  let inserted = 0;
  const todayDate = new Date().toISOString().split('T')[0];
  const CHUNK_SIZE = 12;

  const seedSingle = async (inst: Institution): Promise<boolean> => {
    const slug = (inst.slug || generateInstitutionSlug(inst.name)).slice(0, 160);
    const slugRef = doc(db, 'institution_slugs', slug);
    const slugSnap = await getDoc(slugRef);
    if (slugSnap.exists()) return false;

    const instId =
      inst.id && /^[a-zA-Z0-9_-]+$/.test(inst.id)
        ? inst.id
        : doc(collection(db, 'institutions')).id;
    const instRef = doc(db, 'institutions', instId);
    const existingInst = await getDoc(instRef);
    if (existingInst.exists()) return false;

    const rawDoc = stripUndefinedDeep({
      id: instId,
      slug,
      name: (inst.name || '').slice(0, 200),
      commonName: clampStr(inst.commonName, 160),
      acronym: clampStr(inst.acronym, 40),
      category: inst.category,
      level: inst.level,
      ownership: inst.ownership,
      state: (inst.state || 'FCT Abuja').slice(0, 64),
      lga: clampStr(inst.lga, 100),
      city: (inst.city || inst.state || 'Abuja').slice(0, 100),
      address: clampStr(inst.address, 300),
      establishmentYear: Number(inst.establishmentYear || 1960),
      motto: clampStr(inst.motto, 240),
      websiteUrl: clampStr(inst.websiteUrl, 300),
      email: clampStr(inst.email, 180),
      phone: clampStr(inst.phone, 64),
      logoUrl: clampStr(inst.logoUrl, 500),
      coverImageUrl: clampStr(inst.coverImageUrl, 500),
      description: (inst.description || 'Nigerian educational institution').slice(0, 5000),
      accreditationBody: (inst.accreditationBody || 'NUC').slice(0, 160),
      accreditationStatus: clampStr(inst.accreditationStatus, 160),
      accreditationReference: clampStr(inst.accreditationReference, 160),
      verificationStatus: 'pending_verification',
      publicationStatus: 'unpublished',
      isArchived: false,
      chancellorOrPrincipal: clampStr(inst.chancellorOrPrincipal, 160),
      studentPopulationRange: clampStr(inst.studentPopulationRange, 100),
      academicStaffCount: inst.academicStaffCount,
      nationalRanking: inst.nationalRanking,
      schoolFeesRange: clampStr(inst.schoolFeesRange, 200),
      sourceReference: sanitizeSourceRef(inst.sourceReference),
      admissionInfo: sanitizeAdmissionInfo(inst.admissionInfo),
      faculties: inst.faculties?.slice(0, 50),
      facilities: inst.facilities?.slice(0, 50),
      formerNames: inst.formerNames?.slice(0, 20),
      successorName: clampStr(inst.successorName, 200),
      isHistorical: inst.isHistorical,
      isFeatured: Boolean(inst.isFeatured),
      operationalStatusNote: clampStr(inst.operationalStatusNote, 1000),
      createdBy: actor.id,
      createdByName: actor.fullName,
      updatedBy: actor.id,
      updatedByName: actor.fullName,
      lastUpdated: inst.lastUpdated || todayDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      const batch = writeBatch(db);
      batch.set(instRef, rawDoc);
      batch.set(slugRef, {
        institutionId: instId,
        name: rawDoc.name,
        createdBy: actor.id,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      if (inst.verificationStatus === 'verified') {
        await updateDoc(instRef, {
          verificationStatus: 'verified',
          verifiedBy: actor.id,
          verifiedByName: actor.fullName,
          verifiedAt: new Date().toISOString(),
          sourceReference: sanitizeSourceRef(inst.sourceReference) || {
            name: inst.accreditationBody || 'NUC / Statutory Charter Registry',
            verificationDate: todayDate,
          },
          updatedBy: actor.id,
          updatedByName: actor.fullName,
          lastUpdated: todayDate,
          updatedAt: serverTimestamp(),
        });

        if (inst.publicationStatus === 'published' && !inst.isArchived) {
          await updateDoc(instRef, {
            publicationStatus: 'published',
            isArchived: false,
            publishedBy: actor.id,
            publishedByName: actor.fullName,
            publishedAt: new Date().toISOString(),
            updatedBy: actor.id,
            updatedByName: actor.fullName,
            lastUpdated: todayDate,
            updatedAt: serverTimestamp(),
          });
        }
      }
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `institutions/${instId}`);
    }
  };

  for (let i = 0; i < baselineInstitutions.length; i += CHUNK_SIZE) {
    const chunk = baselineInstitutions.slice(i, i + CHUNK_SIZE);
    const results = await Promise.all(chunk.map((inst) => seedSingle(inst)));
    inserted += results.filter(Boolean).length;
  }

  if (inserted > 0) {
    const logRef = doc(collection(db, 'audit_logs'));
    await setDoc(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        'REGISTRY_BASELINE_SYNC',
        'Institution',
        'batch-seed',
        `Imported ${inserted} baseline Nigerian institutions into Firestore database.`
      )
    );
  }

  return inserted;
}

// ------------------------------------------------------------
// BASELINE INSTITUTION UPSERT HELPER (FOR ADMIN EDITS ON 705+ BASELINE)
// ------------------------------------------------------------
export async function ensureBaselineInstitutionInFirestore(
  inst: Institution,
  actor: UserProfile
): Promise<void> {
  const instRef = doc(db, 'institutions', inst.id);
  const existing = await getDoc(instRef);
  if (existing.exists()) return;

  const todayDate = new Date().toISOString().split('T')[0];
  const slug = generateInstitutionSlug(inst.slug || inst.name).slice(0, 160);
  const slugRef = doc(db, 'institution_slugs', slug);
  const safeYear = Math.max(1840, Math.min(2100, Number(inst.establishmentYear || 1960)));
  const rawDesc = (inst.description || '').trim();
  const safeDesc = (rawDesc.length >= 10
    ? rawDesc
    : `${inst.name} (${inst.state || 'Nigeria'}) official educational registry profile.`).slice(0, 5000);

  const initialDoc = stripUndefinedDeep({
    id: inst.id,
    slug,
    name: (inst.name || '').slice(0, 200),
    commonName: clampStr(inst.commonName, 160),
    acronym: clampStr(inst.acronym, 40),
    category: inst.category,
    level: inst.level,
    ownership: inst.ownership,
    state: (inst.state || 'FCT Abuja').slice(0, 64),
    lga: clampStr(inst.lga, 100),
    city: (inst.city || inst.state || 'Abuja').slice(0, 100),
    address: clampStr(inst.address, 300),
    establishmentYear: safeYear,
    motto: clampStr(inst.motto, 240),
    websiteUrl: clampStr(inst.websiteUrl, 300),
    email: clampStr(inst.email, 180),
    phone: clampStr(inst.phone, 64),
    logoUrl: clampStr(inst.logoUrl, 500),
    coverImageUrl: clampStr(inst.coverImageUrl, 500),
    description: safeDesc,
    accreditationBody: (inst.accreditationBody || 'NUC / Federal Ministry of Education').trim().slice(0, 160),
    accreditationStatus: clampStr(inst.accreditationStatus, 160),
    accreditationReference: clampStr(inst.accreditationReference, 160),
    verificationStatus: 'pending_verification',
    publicationStatus: 'unpublished',
    isArchived: false,
    chancellorOrPrincipal: clampStr(inst.chancellorOrPrincipal, 160),
    studentPopulationRange: clampStr(inst.studentPopulationRange, 100),
    academicStaffCount: inst.academicStaffCount,
    nationalRanking: inst.nationalRanking,
    schoolFeesRange: clampStr(inst.schoolFeesRange, 200),
    sourceReference: sanitizeSourceRef(inst.sourceReference),
    admissionInfo: sanitizeAdmissionInfo(inst.admissionInfo),
    faculties: inst.faculties?.slice(0, 50),
    facilities: inst.facilities?.slice(0, 50),
    formerNames: inst.formerNames?.slice(0, 20),
    successorName: clampStr(inst.successorName, 200),
    isHistorical: inst.isHistorical,
    isFeatured: Boolean(inst.isFeatured),
    operationalStatusNote: clampStr(inst.operationalStatusNote, 1000),
    createdBy: actor.id.slice(0, 128),
    createdByName: (actor.fullName || 'Super Admin').slice(0, 120),
    updatedBy: actor.id.slice(0, 128),
    updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
    lastUpdated: inst.lastUpdated || todayDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const slugSnap = await getDoc(slugRef);
  const batch = writeBatch(db);
  batch.set(instRef, initialDoc);
  if (!slugSnap.exists()) {
    batch.set(slugRef, {
      institutionId: inst.id,
      name: initialDoc.name,
      createdBy: actor.id.slice(0, 128),
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();

  if (inst.verificationStatus === 'verified') {
    await updateDoc(instRef, {
      verificationStatus: 'verified',
      verifiedBy: actor.id.slice(0, 128),
      verifiedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      verifiedAt: new Date().toISOString(),
      sourceReference: sanitizeSourceRef(inst.sourceReference) || {
        name: (inst.accreditationBody || 'NUC / Statutory Registry').slice(0, 240),
        verificationDate: todayDate,
      },
      updatedBy: actor.id.slice(0, 128),
      updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
      lastUpdated: todayDate,
      updatedAt: serverTimestamp(),
    });
    if (inst.publicationStatus === 'published' && !inst.isArchived) {
      await updateDoc(instRef, {
        publicationStatus: 'published',
        isArchived: false,
        publishedBy: actor.id.slice(0, 128),
        publishedByName: (actor.fullName || 'Super Admin').slice(0, 120),
        publishedAt: new Date().toISOString(),
        updatedBy: actor.id.slice(0, 128),
        updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
        lastUpdated: todayDate,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

// ------------------------------------------------------------
// VERIFIED REGISTRAR ACCESS REQUESTS & SCOPED CHANGE PROPOSALS
// ------------------------------------------------------------

function mapAccessRequestDoc(id: string, data: Record<string, any>): RegistrarAccessRequest {
  return {
    id: data.id || id,
    applicantUid: data.applicantUid || '',
    applicantGoogleEmail: data.applicantGoogleEmail || '',
    applicantName: data.applicantName || '',
    officialTitle: data.officialTitle || '',
    institutionId: data.institutionId || '',
    institutionName: data.institutionName || '',
    institutionWebsite: data.institutionWebsite || undefined,
    officialEmail: data.officialEmail || '',
    officialPhone: data.officialPhone || '',
    verificationImageData: data.verificationImageData || undefined,
    preferredCallDate: data.preferredCallDate || '',
    preferredCallTimeWat: data.preferredCallTimeWat || '',
    callChannel: data.callChannel || 'Phone Call',
    authorizationNotes: data.authorizationNotes || undefined,
    domainMatched: Boolean(data.domainMatched),
    status: data.status || 'pending_review',
    adminNotes: data.adminNotes || undefined,
    reviewedBy: data.reviewedBy || undefined,
    reviewedByName: data.reviewedByName || undefined,
    reviewedAt: data.reviewedAt || undefined,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function submitRegistrarAccessRequest(
  payload: {
    applicantName: string;
    officialTitle: string;
    institution: Institution;
    officialEmail: string;
    officialPhone: string;
    verificationImageData?: string;
    preferredCallDate: string;
    preferredCallTimeWat: string;
    callChannel: string;
    authorizationNotes?: string;
  },
  actor: UserProfile
): Promise<RegistrarAccessRequest> {
  const reqRef = doc(collection(db, 'institution_access_requests'));
  let domainMatched = false;
  try {
    const emailDomain = (payload.officialEmail.split('@')[1] || '').toLowerCase().trim();
    const websiteHost = payload.institution.websiteUrl
      ? new URL(
          payload.institution.websiteUrl.startsWith('http')
            ? payload.institution.websiteUrl
            : `https://${payload.institution.websiteUrl}`
        ).hostname
          .replace(/^www\./, '')
          .toLowerCase()
      : '';
    if (emailDomain && websiteHost && (emailDomain === websiteHost || emailDomain.endsWith(`.${websiteHost}`))) {
      domainMatched = true;
    }
  } catch {
    domainMatched = false;
  }

  const rawDoc = stripUndefinedDeep({
    id: reqRef.id,
    applicantUid: actor.id.slice(0, 128),
    applicantGoogleEmail: (actor.email || '').slice(0, 180),
    applicantName: payload.applicantName.trim().slice(0, 120),
    officialTitle: payload.officialTitle.trim().slice(0, 120),
    institutionId: payload.institution.id,
    institutionName: payload.institution.name.slice(0, 200),
    institutionWebsite: clampStr(payload.institution.websiteUrl, 300),
    officialEmail: payload.officialEmail.trim().toLowerCase().slice(0, 180),
    officialPhone: payload.officialPhone.trim().slice(0, 64),
    verificationImageData: clampStr(payload.verificationImageData, 148000),
    preferredCallDate: payload.preferredCallDate.trim().slice(0, 32),
    preferredCallTimeWat: payload.preferredCallTimeWat.trim().slice(0, 32),
    callChannel: payload.callChannel.trim().slice(0, 64),
    authorizationNotes: clampStr(payload.authorizationNotes, 1500),
    domainMatched,
    status: 'pending_review' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(reqRef, rawDoc);
    const saved = await getDoc(reqRef);
    return mapAccessRequestDoc(saved.id, saved.data() || rawDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institution_access_requests/${reqRef.id}`);
  }
}

export async function fetchMyRegistrarAccessRequests(uid: string): Promise<RegistrarAccessRequest[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'institution_access_requests'),
        where('applicantUid', '==', uid),
        limit(20)
      )
    );
    return snap.docs
      .map((d) => mapAccessRequestDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institution_access_requests');
  }
}

export async function fetchAllRegistrarAccessRequests(): Promise<RegistrarAccessRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'institution_access_requests'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => mapAccessRequestDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institution_access_requests');
  }
}

export async function reviewRegistrarAccessRequest(
  request: RegistrarAccessRequest,
  decision: 'call_scheduled' | 'approved' | 'rejected',
  adminNotes: string | undefined,
  actor: UserProfile
): Promise<void> {
  const reqRef = doc(db, 'institution_access_requests', request.id);
  const logRef = doc(collection(db, 'audit_logs'));
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.update(
      reqRef,
      stripUndefinedDeep({
        status: decision,
        adminNotes: clampStr(adminNotes, 1000) ?? '',
        reviewedBy: actor.id.slice(0, 128),
        reviewedByName: (actor.fullName || 'Super Admin').slice(0, 120),
        reviewedAt: nowIso.slice(0, 64),
        updatedAt: serverTimestamp(),
      })
    );

    if (decision === 'approved') {
      batch.update(doc(db, 'users', request.applicantUid), {
        role: 'institution_admin',
        institutionId: request.institutionId,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        `REGISTRAR_ACCESS_${decision.toUpperCase()}`,
        'RegistrarAccessRequest',
        request.id,
        `${decision.toUpperCase()} scoped registrar access for ${request.applicantName} (${request.officialTitle}) on "${request.institutionName}".`
      )
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institution_access_requests/${request.id}`);
  }
}

export const NEW_INSTITUTION_SUBMISSION_ID = 'new-institution-submission';

export interface SubmitSchoolUpdateOptions {
  officialTitle?: string;
  officialEmail?: string;
  officialPhone?: string;
  domainMatched?: boolean;
  isNewInstitution?: boolean;
  verificationImageData?: string;
  newInstitutionMeta?: {
    state?: string;
    level?: string;
    ownership?: string;
    accreditationBody?: string;
    city?: string;
    lga?: string;
    acronym?: string;
  };
}

function mapChangeProposalDoc(id: string, data: Record<string, any>): InstitutionChangeProposal {
  return {
    id: data.id || id,
    institutionId: data.institutionId || '',
    institutionName: data.institutionName || '',
    proposerUid: data.proposerUid || '',
    proposerName: data.proposerName || '',
    proposerEmail: data.proposerEmail || '',
    officialTitle: data.officialTitle || undefined,
    officialEmail: data.officialEmail || undefined,
    officialPhone: data.officialPhone || undefined,
    domainMatched: data.domainMatched !== undefined ? Boolean(data.domainMatched) : undefined,
    isNewInstitution: data.isNewInstitution !== undefined ? Boolean(data.isNewInstitution) : undefined,
    verificationImageData: data.verificationImageData || undefined,
    newInstitutionMeta: data.newInstitutionMeta || undefined,
    summary: data.summary || '',
    proposedUpdates: data.proposedUpdates || {},
    status: data.status || 'pending',
    reviewedBy: data.reviewedBy || undefined,
    reviewedByName: data.reviewedByName || undefined,
    reviewedNotes: data.reviewedNotes || undefined,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function submitInstitutionChangeProposal(
  institution: Pick<Institution, 'id' | 'name'>,
  summary: string,
  proposedUpdates: Partial<Institution>,
  actor: UserProfile,
  options?: SubmitSchoolUpdateOptions
): Promise<InstitutionChangeProposal> {
  const propRef = doc(collection(db, 'institution_change_proposals'));

  const allowedUpdates: Record<string, any> = stripUndefinedDeep({
    description: clampStr(proposedUpdates.description, 5000),
    motto: clampStr(proposedUpdates.motto, 240),
    websiteUrl: clampStr(proposedUpdates.websiteUrl, 300),
    email: clampStr(proposedUpdates.email, 180),
    phone: clampStr(proposedUpdates.phone, 64),
    address: clampStr(proposedUpdates.address, 300),
    chancellorOrPrincipal: clampStr(proposedUpdates.chancellorOrPrincipal, 160),
    studentPopulationRange: clampStr(proposedUpdates.studentPopulationRange, 100),
    schoolFeesRange: clampStr(proposedUpdates.schoolFeesRange, 200),
    admissionInfo: proposedUpdates.admissionInfo
      ? sanitizeAdmissionInfo(proposedUpdates.admissionInfo)
      : undefined,
    faculties: proposedUpdates.faculties
      ? stripUndefinedDeep(proposedUpdates.faculties.slice(0, 50))
      : undefined,
    facilities: proposedUpdates.facilities
      ? stripUndefinedDeep(proposedUpdates.facilities.slice(0, 50))
      : undefined,
  });

  const cleanMeta = options?.newInstitutionMeta
    ? stripUndefinedDeep({
        state: clampStr(options.newInstitutionMeta.state, 64),
        level: clampStr(options.newInstitutionMeta.level, 64),
        ownership: clampStr(options.newInstitutionMeta.ownership, 64),
        accreditationBody: clampStr(options.newInstitutionMeta.accreditationBody, 160),
        city: clampStr(options.newInstitutionMeta.city, 80),
        lga: clampStr(options.newInstitutionMeta.lga, 80),
        acronym: clampStr(options.newInstitutionMeta.acronym, 32),
      })
    : undefined;

  const isNewInst = Boolean(
    options?.isNewInstitution || institution.id === NEW_INSTITUTION_SUBMISSION_ID
  );

  const rawDoc = stripUndefinedDeep({
    id: propRef.id,
    institutionId: (isNewInst ? NEW_INSTITUTION_SUBMISSION_ID : institution.id).slice(0, 128),
    institutionName: institution.name.trim().slice(0, 200),
    proposerUid: actor.id.slice(0, 128),
    proposerName: (actor.fullName || 'Institutional Representative').slice(0, 120),
    proposerEmail: (actor.email || '').slice(0, 180),
    officialTitle: clampStr(options?.officialTitle, 120),
    officialEmail: clampStr(options?.officialEmail, 180),
    officialPhone: clampStr(options?.officialPhone, 64),
    domainMatched: options?.domainMatched,
    isNewInstitution: isNewInst || undefined,
    verificationImageData: options?.verificationImageData
      ? options.verificationImageData.slice(0, 150000)
      : undefined,
    newInstitutionMeta: cleanMeta && Object.keys(cleanMeta).length > 0 ? cleanMeta : undefined,
    summary: summary.trim().slice(0, 600),
    proposedUpdates: allowedUpdates,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(propRef, rawDoc);
    const saved = await getDoc(propRef);
    return mapChangeProposalDoc(saved.id, saved.data() || rawDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `institution_change_proposals/${propRef.id}`);
  }
}

export async function fetchMyChangeProposals(uid: string): Promise<InstitutionChangeProposal[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'institution_change_proposals'),
        where('proposerUid', '==', uid),
        limit(40)
      )
    );
    return snap.docs
      .map((d) => mapChangeProposalDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institution_change_proposals');
  }
}

export async function fetchAllChangeProposals(): Promise<InstitutionChangeProposal[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'institution_change_proposals'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => mapChangeProposalDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'institution_change_proposals');
  }
}

export async function reviewInstitutionChangeProposal(
  proposal: InstitutionChangeProposal,
  decision: 'approved' | 'rejected',
  reviewedNotes: string | undefined,
  baselineInstitution: Institution | undefined,
  actor: UserProfile
): Promise<void> {
  const propRef = doc(db, 'institution_change_proposals', proposal.id);
  const isExistingTarget =
    !proposal.isNewInstitution && proposal.institutionId !== NEW_INSTITUTION_SUBMISSION_ID;
  const instRef = isExistingTarget
    ? doc(db, 'institutions', proposal.institutionId)
    : null;
  const logRef = doc(collection(db, 'audit_logs'));
  const todayDate = new Date().toISOString().split('T')[0];

  try {
    if (decision === 'approved' && isExistingTarget && baselineInstitution) {
      await ensureBaselineInstitutionInFirestore(baselineInstitution, actor);
    }

    const batch = writeBatch(db);
    batch.update(
      propRef,
      stripUndefinedDeep({
        status: decision,
        reviewedBy: actor.id.slice(0, 128),
        reviewedByName: (actor.fullName || 'Super Admin').slice(0, 120),
        reviewedNotes: clampStr(reviewedNotes, 1000) ?? '',
        updatedAt: serverTimestamp(),
      })
    );

    if (decision === 'approved' && instRef) {
      const updates: Record<string, any> = stripUndefinedDeep({
        ...proposal.proposedUpdates,
        updatedBy: actor.id.slice(0, 128),
        updatedByName: (actor.fullName || 'Super Admin').slice(0, 120),
        lastUpdated: todayDate,
        updatedAt: serverTimestamp(),
      });
      batch.update(instRef, updates);
    }

    batch.set(
      logRef,
      buildAuditEntry(
        logRef.id,
        actor,
        `PROPOSAL_${decision.toUpperCase()}`,
        'Institution',
        proposal.institutionId,
        `${decision.toUpperCase()} submitted school update form for "${proposal.institutionName}" (${proposal.summary}).`
      )
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institution_change_proposals/${proposal.id}`);
  }
}

// ------------------------------------------------------------
// REAL-TIME RESOURCE DOWNLOAD COUNTS & SHARED MATERIALS
// ------------------------------------------------------------

export function subscribeResourceMetrics(
  onChange: (counts: Record<string, number>) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'resource_metrics'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const counts: Record<string, number> = {};
      snap.forEach((d) => {
        const data = d.data();
        counts[d.id] = Number(data.downloadCount || 0);
      });
      onChange(counts);
    },
    (err) => {
      console.warn('Resource metrics listener notice:', err);
    }
  );
}

export async function incrementResourceMetricInFirestore(resourceId: string): Promise<number> {
  const metricRef = doc(db, 'resource_metrics', resourceId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(metricRef);
      if (!snap.exists()) {
        tx.set(metricRef, {
          id: resourceId,
          downloadCount: 1,
          lastDownloadedAt: serverTimestamp(),
        });
        return 1;
      }
      const nextCount = Number(snap.data().downloadCount || 0) + 1;
      tx.update(metricRef, {
        downloadCount: nextCount,
        lastDownloadedAt: serverTimestamp(),
      });
      return nextCount;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `resource_metrics/${resourceId}`);
  }
}

export function subscribeSharedResources(
  onChange: (items: SharedResourceItem[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'shared_resources'), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list: SharedResourceItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title || '',
          category: data.category || 'Study Notes',
          educationLevel: data.educationLevel || '100 Level',
          targetSubject: data.targetSubject || '',
          institutionId: data.institutionId || undefined,
          institutionName: data.institutionName || undefined,
          courseDepartment: data.courseDepartment || undefined,
          description: data.description || undefined,
          resourceUrl: data.resourceUrl || undefined,
          fileFormat: data.fileFormat || 'Summary (.txt)',
          authorUid: data.authorUid || '',
          authorName: data.authorName || 'Student Contributor',
          downloadCount: Number(data.downloadCount || 0),
          createdAt: tsToIso(data.createdAt),
        };
      });
      onChange(list);
    },
    (err) => {
      console.warn('Shared resources listener notice:', err);
    }
  );
}

export async function createSharedResourceInFirestore(
  input: {
    title: string;
    category: string;
    educationLevel: string;
    targetSubject: string;
    institutionId?: string;
    institutionName?: string;
    courseDepartment?: string;
    description?: string;
    resourceUrl?: string;
  },
  actor: UserProfile
): Promise<number> {
  const cleanDescription = (input.description || '').trim().slice(0, 1200);
  const eligibleForReward = cleanDescription.length >= 20;
  if (eligibleForReward) {
    await ensureEduWalletExists(actor.id);
  }

  const ref = doc(collection(db, 'shared_resources'));
  const txRef = doc(collection(db, 'edu_token_ledger'));
  const walletRef = doc(db, 'edu_wallets', actor.id);

  try {
    await runTransaction(db, async (tx) => {
      const walletSnap = eligibleForReward ? await tx.get(walletRef) : null;

      tx.set(
        ref,
        stripUndefinedDeep({
          id: ref.id,
          title: input.title.trim().slice(0, 200),
          category: input.category.trim().slice(0, 64),
          educationLevel: input.educationLevel.trim().slice(0, 80),
          targetSubject: input.targetSubject.trim().slice(0, 160),
          institutionId: clampStr(input.institutionId, 128),
          institutionName: clampStr(input.institutionName, 200),
          courseDepartment: clampStr(input.courseDepartment, 120),
          description: cleanDescription || undefined,
          resourceUrl: clampStr(input.resourceUrl, 400),
          fileFormat: input.resourceUrl ? 'External Link' : 'Study Notes (.txt)',
          authorUid: actor.id.slice(0, 128),
          authorName: (actor.fullName || 'Student Contributor').slice(0, 120),
          downloadCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      if (eligibleForReward && walletSnap && walletSnap.exists()) {
        const curBal = Number(walletSnap.data().balance || 0);
        const curEarned = Number(walletSnap.data().totalEarned || 0);
        tx.set(txRef, {
          id: txRef.id,
          uid: actor.id.slice(0, 128),
          direction: 'credit',
          amount: 25,
          sourceType: 'resource_contribution',
          sourceRefId: ref.id,
          description: `Shared study material "${input.title.trim().slice(0, 80)}"`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
        tx.update(walletRef, {
          balance: curBal + 25,
          totalEarned: curEarned + 25,
          lastTxId: txRef.id,
          updatedAt: serverTimestamp(),
        });
      }
    });
    return eligibleForReward ? 25 : 0;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shared_resources/${ref.id}`);
  }
}

export async function incrementSharedResourceDownloadInFirestore(resourceId: string): Promise<void> {
  const ref = doc(db, 'shared_resources', resourceId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const nextCount = Number(snap.data().downloadCount || 0) + 1;
      tx.update(ref, {
        downloadCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shared_resources/${resourceId}`);
  }
}

// ------------------------------------------------------------
// PHASE 1 COMMUNITY FORUM & STUDENT STUDY COMMUNITIES (FIRESTORE)
// ------------------------------------------------------------

export function subscribeStudyCommunities(
  onChange: (items: StudyCommunity[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'study_communities'), orderBy('memberCount', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items: StudyCommunity[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          name: data.name || 'Study Circle',
          focusArea: data.focusArea || 'General',
          communityScope: data.communityScope || undefined,
          institutionId: data.institutionId || undefined,
          institutionName: data.institutionName || undefined,
          discipline: data.discipline || undefined,
          courseName: data.courseName || undefined,
          description: data.description || '',
          createdByUid: data.createdByUid || '',
          createdByName: data.createdByName || 'Member',
          memberUids: Array.isArray(data.memberUids) ? data.memberUids : [],
          memberCount: Number(data.memberCount || 0),
          createdAt: tsToIso(data.createdAt),
        };
      });
      onChange(items);
    },
    (err) => {
      console.warn('Study communities listener notice:', err);
    }
  );
}

export async function createStudyCommunityInFirestore(
  input: {
    name: string;
    focusArea: string;
    communityScope?: 'school' | 'discipline' | 'school_course' | 'exam_prep';
    institutionId?: string;
    institutionName?: string;
    discipline?: string;
    courseName?: string;
    description: string;
  },
  actor: UserProfile
): Promise<void> {
  const ref = doc(collection(db, 'study_communities'));
  try {
    await setDoc(
      ref,
      stripUndefinedDeep({
        id: ref.id,
        name: input.name.trim().slice(0, 120),
        focusArea: input.focusArea.trim().slice(0, 80),
        communityScope: input.communityScope || undefined,
        institutionId: clampStr(input.institutionId, 128),
        institutionName: clampStr(input.institutionName, 200),
        discipline: clampStr(input.discipline, 100),
        courseName: clampStr(input.courseName, 160),
        description: input.description.trim().slice(0, 600),
        createdByUid: actor.id.slice(0, 128),
        createdByName: (actor.fullName || 'Student').slice(0, 120),
        memberUids: [actor.id.slice(0, 128)],
        memberCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `study_communities/${ref.id}`);
  }
}

export async function toggleJoinStudyCommunityInFirestore(
  communityId: string,
  uid: string
): Promise<boolean> {
  const ref = doc(db, 'study_communities', communityId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Community not found');
      const data = snap.data();
      const currentMembers: string[] = Array.isArray(data.memberUids) ? data.memberUids : [];
      const isMember = currentMembers.includes(uid);
      const nextMembers = isMember
        ? currentMembers.filter((m) => m !== uid)
        : [...currentMembers, uid].slice(0, 500);
      const nextCount = isMember
        ? Math.max(0, Number(data.memberCount || currentMembers.length) - 1)
        : Number(data.memberCount || currentMembers.length) + 1;
      tx.update(ref, {
        memberUids: nextMembers,
        memberCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return !isMember;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `study_communities/${communityId}`);
  }
}

export function subscribeCommunityPosts(
  onChange: (posts: CommunityPost[]) => void
): () => void {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'community_posts'), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const posts: CommunityPost[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title || '',
          body: data.body || '',
          category: data.category || 'JAMB Prep',
          communityId: data.communityId || undefined,
          communityName: data.communityName || undefined,
          authorUid: data.authorUid || '',
          authorName: data.authorName || 'Student',
          authorRole: data.authorRole || 'student',
          authorSchool: data.authorSchool || undefined,
          repliesCount: Number(data.repliesCount || 0),
          upvotesCount: Number(data.upvotesCount || 0),
          upvoterUids: Array.isArray(data.upvoterUids) ? data.upvoterUids : [],
          bountyAmount: data.bountyAmount !== undefined ? Number(data.bountyAmount) : 0,
          bountyStatus: data.bountyStatus || 'none',
          acceptedReplyId: data.acceptedReplyId || undefined,
          bountyRecipientUid: data.bountyRecipientUid || undefined,
          bountyRecipientName: data.bountyRecipientName || undefined,
          createdAt: tsToIso(data.createdAt),
        };
      });
      onChange(posts);
    },
    (err) => {
      console.warn('Community posts listener notice:', err);
    }
  );
}

export async function createCommunityPostInFirestore(
  input: {
    title: string;
    body: string;
    category: string;
    communityId?: string;
    communityName?: string;
    bountyAmount?: number;
  },
  actor: UserProfile
): Promise<void> {
  const bounty = Math.round(Number(input.bountyAmount || 0));
  if (bounty > 0) {
    if (bounty < 10 || bounty > 500) {
      throw new Error('Solution bounty must be between 10 and 500 EDU.');
    }
    await ensureEduWalletExists(actor.id);
  }

  const ref = doc(collection(db, 'community_posts'));
  const walletRef = doc(db, 'edu_wallets', actor.id);
  const txRef = doc(collection(db, 'edu_token_ledger'));

  try {
    await runTransaction(db, async (tx) => {
      let curBal = 0;
      let curSpent = 0;
      if (bounty > 0) {
        const walletSnap = await tx.get(walletRef);
        curBal = walletSnap.exists() ? Number(walletSnap.data().balance || 0) : 0;
        curSpent = walletSnap.exists() ? Number(walletSnap.data().totalSpent || 0) : 0;
        if (curBal < bounty) {
          throw new Error(`Insufficient EDU balance. You have ${curBal} EDU available.`);
        }
      }

      tx.set(
        ref,
        stripUndefinedDeep({
          id: ref.id,
          title: input.title.trim().slice(0, 240),
          body: input.body.trim().slice(0, 3000),
          category: input.category.trim().slice(0, 64),
          communityId: clampStr(input.communityId, 128),
          communityName: clampStr(input.communityName, 120),
          authorUid: actor.id.slice(0, 128),
          authorName: (actor.fullName || 'Student').slice(0, 120),
          authorRole: actor.role || 'student',
          authorSchool: clampStr(actor.schoolName, 200),
          repliesCount: 0,
          upvotesCount: 0,
          upvoterUids: [],
          bountyAmount: bounty,
          bountyStatus: bounty > 0 ? 'open' : 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      if (bounty > 0) {
        tx.set(txRef, {
          id: txRef.id,
          uid: actor.id.slice(0, 128),
          direction: 'debit',
          amount: bounty,
          sourceType: 'question_bounty_lock',
          sourceRefId: ref.id,
          description: `Locked ${bounty} EDU bounty on question "${input.title.trim().slice(0, 80)}"`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
        tx.update(walletRef, {
          balance: curBal - bounty,
          totalSpent: curSpent + bounty,
          lastTxId: txRef.id,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith('Insufficient') || err.message.startsWith('Solution bounty'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `community_posts/${ref.id}`);
  }
}

export async function awardCommunityPostBountyInFirestore(
  post: CommunityPost,
  reply: CommunityReply,
  actorUid: string
): Promise<number> {
  if (post.authorUid !== actorUid) {
    throw new Error('Only the question author can award this bounty.');
  }
  if (post.bountyStatus !== 'open' || !post.bountyAmount || post.bountyAmount <= 0) {
    throw new Error('This question does not have an open bounty.');
  }
  if (reply.authorUid === actorUid) {
    throw new Error('You cannot award a solution bounty to your own reply.');
  }

  const postRef = doc(db, 'community_posts', post.id);
  const recipientWalletRef = doc(db, 'edu_wallets', reply.authorUid);
  const txRef = doc(collection(db, 'edu_token_ledger'));
  const bounty = Number(post.bountyAmount);

  try {
    await runTransaction(db, async (tx) => {
      const [postSnap, walletSnap] = await Promise.all([
        tx.get(postRef),
        tx.get(recipientWalletRef),
      ]);
      if (!postSnap.exists()) throw new Error('Discussion post not found.');
      const pData = postSnap.data();
      if (pData.bountyStatus !== 'open') {
        throw new Error('Bounty has already been awarded.');
      }

      tx.update(postRef, {
        bountyStatus: 'awarded',
        acceptedReplyId: reply.id,
        bountyRecipientUid: reply.authorUid,
        bountyRecipientName: (reply.authorName || 'Contributor').slice(0, 120),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txRef.id,
        uid: reply.authorUid,
        direction: 'credit',
        amount: bounty,
        sourceType: 'question_bounty_payout',
        sourceRefId: post.id,
        description: `Accepted solution on "${post.title.slice(0, 80)}" (+${bounty} EDU)`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      if (!walletSnap.exists()) {
        tx.set(recipientWalletRef, {
          uid: reply.authorUid,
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
    return bounty;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `community_posts/${post.id}`);
  }
}

export async function toggleUpvoteCommunityPostInFirestore(
  postId: string,
  uid: string
): Promise<void> {
  const ref = doc(db, 'community_posts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      const voters: string[] = Array.isArray(data.upvoterUids) ? data.upvoterUids : [];
      const hasVoted = voters.includes(uid);
      const nextVoters = hasVoted ? voters.filter((v) => v !== uid) : [...voters, uid].slice(0, 500);
      const nextUpvotes = hasVoted
        ? Math.max(0, Number(data.upvotesCount || voters.length) - 1)
        : Number(data.upvotesCount || voters.length) + 1;
      tx.update(ref, {
        upvoterUids: nextVoters,
        upvotesCount: nextUpvotes,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `community_posts/${postId}`);
  }
}

export async function fetchRepliesForPost(postId: string): Promise<CommunityReply[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'community_posts', postId, 'replies'),
        where('postId', '==', postId),
        limit(100)
      )
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          postId: data.postId || postId,
          body: data.body || '',
          authorUid: data.authorUid || '',
          authorName: data.authorName || 'Student',
          authorRole: data.authorRole || 'student',
          authorSchool: data.authorSchool || undefined,
          createdAt: tsToIso(data.createdAt),
        };
      })
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `community_posts/${postId}/replies`);
  }
}

export async function addReplyToCommunityPostInFirestore(
  postId: string,
  body: string,
  actor: UserProfile
): Promise<void> {
  const postRef = doc(db, 'community_posts', postId);
  const replyRef = doc(collection(db, 'community_posts', postId, 'replies'));
  try {
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) throw new Error('Discussion post not found');
      const nextReplies = Number(postSnap.data().repliesCount || 0) + 1;

      tx.set(
        replyRef,
        stripUndefinedDeep({
          id: replyRef.id,
          postId,
          body: body.trim().slice(0, 2000),
          authorUid: actor.id.slice(0, 128),
          authorName: (actor.fullName || 'Student').slice(0, 120),
          authorRole: actor.role || 'student',
          authorSchool: clampStr(actor.schoolName, 200),
          createdAt: serverTimestamp(),
        })
      );
      tx.update(postRef, {
        repliesCount: nextReplies,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `community_posts/${postId}/replies/${replyRef.id}`);
  }
}

