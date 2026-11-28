# EduSphere Nigeria — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Unpublished Isolation**: Public visitors and non-staff users may ONLY read (`/institutions` `get` or `list`) documents where `publicationStatus == 'published'` AND `isArchived == false`. Draft, Pending Verification, Rejected, Unpublished, and Archived records are never readable by ordinary visitors.
2. **Creation Safety**: New `/institutions/{institutionId}` records may only be created by `super_admin` or `institution_admin` with `email_verified == true`. Creation MUST start with `publicationStatus == 'unpublished'`, `isArchived == false`, `verificationStatus in ['draft', 'pending_verification']`, `createdBy == request.auth.uid`, `createdAt == request.time`, and `updatedAt == request.time`.
3. **Separation of Verification & Publication**:
   - Submitting for verification (`pending_verification`) may be performed by `institution_admin` (for their created/assigned institution) or `super_admin`.
   - Approving (`verified`) or Rejecting (`rejected`) an institution may ONLY be performed by `verification_admin` or `super_admin`, MUST record `verifiedBy == request.auth.uid`, and MAY NOT set `publicationStatus == 'published'`. Rejecting an institution forces `publicationStatus == 'unpublished'`.
   - Publishing (`published`) or Unpublishing (`unpublished`) may ONLY be performed by `super_admin`, and Publishing strictly requires `existing().verificationStatus == 'verified'` and `existing().isArchived == false`.
4. **Privilege Escalation Prevention**: Users creating their own `/users/{userId}` document CANNOT assign themselves `super_admin`, `institution_admin`, `verification_admin`, or `editor` unless their email is the verified bootstrapped admin (`oluwatg@gmail.com`) or matches a `pending` `/role_invites/{inviteId}` document verified server-side in Firestore rules. Ordinary users cannot modify their `role` field on update.
5. **PII Isolation**: `/users/{userId}` documents contain PII (`email`, etc.) and are strictly readable only by the document owner or `super_admin`.
6. **Immutability**: `/institutions/{institutionId}/verification_records/{recordId}` and `/audit_logs/{logId}` are append-only (`allow update, delete: if false`).
7. **Duplicate Prevention**: `/institution_slugs/{slug}` enforces unique normalized slugs atomically alongside `/institutions/{institutionId}`.

## 2. The "Dirty Dozen" Adversarial Test Payloads
1. **Unauthenticated Create Institution**: Anonymous/visitor attempts `setDoc('/institutions/evil-1', { ... publicationStatus: 'published' })` -> `PERMISSION_DENIED`.
2. **Self-Verified Create**: Authenticated `institution_admin` attempts `create` on `/institutions/fake-1` with `verificationStatus: 'verified'` and `publicationStatus: 'published'` -> `PERMISSION_DENIED`.
3. **Self-Privilege Escalation**: Ordinary student (`student@gmail.com`) creates `/users/{uid}` with `role: 'super_admin'` -> `PERMISSION_DENIED`.
4. **Unverified Email Token Bypass**: Payload where token email matches bootstrapped admin (`oluwatg@gmail.com`) but `email_verified == false` -> `PERMISSION_DENIED`.
5. **Institution Admin Approving Own School**: `institution_admin` attempts `update` setting `verificationStatus: 'verified'` -> `PERMISSION_DENIED`.
6. **Verification Admin Publishing Unapproved/Approved School**: `verification_admin` attempts `update` setting `publicationStatus: 'published'` -> `PERMISSION_DENIED`.
7. **Publishing Unverified Institution**: Even `super_admin` attempts `update` setting `publicationStatus: 'published'` when `existing().verificationStatus == 'pending_verification'` or `'rejected'` -> `PERMISSION_DENIED`.
8. **Shadow Field Injection**: Authenticated user sends valid institution create/update payload plus unexpected field `extraAdminBypass: true` -> `PERMISSION_DENIED` (`hasOnly` check rejects).
9. **ID / Resource Poisoning**: Creating `/institutions/a...1500chars` or description > 5000 chars or invalid ID characters `../etc` -> `PERMISSION_DENIED` (`isValidId` + `.size()` guards reject).
10. **PII Scraping (`users` list/get)**: Authenticated student attempts `getDoc('/users/other-uid')` or `getDocs('/users')` -> `PERMISSION_DENIED`.
11. **Ordinary Visitor Reading Draft Institution**: Unauthenticated visitor attempts `getDoc('/institutions/draft-id')` or `list` where `verificationStatus == 'draft'` -> `PERMISSION_DENIED`.
12. **Audit Log Tampering / Forged Actor**: Attacker attempts `updateDoc`/`deleteDoc` on `/audit_logs/{logId}` or creates log with `actorUid != request.auth.uid` -> `PERMISSION_DENIED`.
