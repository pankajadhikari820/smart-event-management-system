import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AnnouncementItem,
  AttendanceMethod,
  AttendanceRecord,
  AttendanceStatus,
  CampusEvent,
  CertificateRecord,
  Club,
  ClubApplication,
  ClubFinanceEntry,
  ClubMember,
  ClubPermissionKey,
  ClubPermissions,
  createFullPermissions,
  defaultPermissionsForPosition,
  EventFeedback,
  EventRegistration,
  EventStatus,
  EventWaitlistEntry,
  FIELD_LIMITS,
  Institution,
  InstitutionPolicies,
  PracticeSession,
  UserProfile,
  UserRole,
} from '../types';

function clamp(str: string | undefined, max: number): string {
  return (str || '').trim().slice(0, max);
}

function uniqueUids(uids: (string | undefined)[]): string[] {
  const set = new Set<string>();
  for (const u of uids) {
    if (u && u.trim().length > 0) set.add(u.trim());
  }
  return Array.from(set).slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX);
}

export function hasClubPermission(
  member: ClubMember | undefined | null,
  club: Club | undefined | null,
  userUid: string,
  perm: ClubPermissionKey,
  isHeadOrPlatformAdmin: boolean
): boolean {
  if (isHeadOrPlatformAdmin) return true;
  if (club && club.presidentUid === userUid) return true;
  if (!member || member.membershipStatus !== 'active') return false;
  if (member.position.trim().toLowerCase() === 'president') return true;
  return Boolean(member.permissions && member.permissions[perm]);
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined | null)[][]
) {
  const escapeCell = (val: string | number | boolean | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ------------------------------------------------------------------
// Notifications & Audit Logging
// ------------------------------------------------------------------
export async function createNotification(params: {
  institutionId: string;
  institutionOwnerUid: string;
  userId: string;
  title: string;
  message: string;
  category: string;
  relatedPath?: string;
  createdBy: string;
}) {
  try {
    await addDoc(collection(db, 'notifications'), {
      institutionId: params.institutionId,
      institutionOwnerUid: params.institutionOwnerUid,
      userId: params.userId,
      title: clamp(params.title, 140),
      message: clamp(params.message, 500),
      category: clamp(params.category, 60),
      isRead: false,
      relatedPath: clamp(params.relatedPath, 200),
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notificationIds: string[]) {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.update(doc(db, 'notifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function writeAuditLog(params: {
  institutionId: string;
  institutionOwnerUid: string;
  action: string;
  actorId: string;
  actorName: string;
  targetCollection: string;
  targetId: string;
  clubId?: string;
  details: string;
  authorizedUids: string[];
}) {
  try {
    await addDoc(collection(db, 'audit_logs'), {
      institutionId: params.institutionId,
      institutionOwnerUid: params.institutionOwnerUid,
      action: clamp(params.action, 120),
      actorId: params.actorId,
      actorName: clamp(params.actorName, 120),
      targetCollection: clamp(params.targetCollection, 80),
      targetId: clamp(params.targetId, 128),
      clubId: clamp(params.clubId, 128),
      details: clamp(params.details, 500),
      authorizedUids: uniqueUids([...params.authorizedUids, params.actorId, params.institutionOwnerUid]),
      createdBy: params.actorId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'audit_logs');
  }
}

// ------------------------------------------------------------------
// Institution Settings & Administration
// ------------------------------------------------------------------
export async function updateInstitutionSettings(params: {
  institution: Institution;
  updates: {
    name: string;
    type: Institution['type'];
    contactNumber: string;
    address: string;
    website?: string;
    logoUrl?: string;
    academicYear?: string;
    joinCode: string;
    policies: InstitutionPolicies;
  };
  actor: UserProfile;
}) {
  try {
    await updateDoc(doc(db, 'institutions', params.institution.id), {
      name: clamp(params.updates.name, FIELD_LIMITS.INST_NAME_MAX),
      type: params.updates.type,
      officialEmail: deleteField(),
      contactNumber: clamp(params.updates.contactNumber, 40),
      address: clamp(params.updates.address, 300),
      website: clamp(params.updates.website, 250),
      logoUrl: clamp(params.updates.logoUrl, 500),
      academicYear: clamp(params.updates.academicYear, 30),
      joinCode: clamp(params.updates.joinCode.toUpperCase(), 32),
      policies: {
        requireClubApproval: Boolean(params.updates.policies.requireClubApproval),
        requireEventApproval: Boolean(params.updates.policies.requireEventApproval),
        practiceMinPercent: Math.max(0, Math.min(100, Number(params.updates.policies.practiceMinPercent) || 75)),
        requireEventDayPresent: Boolean(params.updates.policies.requireEventDayPresent),
        certificateTagline: clamp(params.updates.policies.certificateTagline, 180),
      },
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.institution.id,
      institutionOwnerUid: params.institution.ownerUid,
      action: 'INSTITUTION_SETTINGS_UPDATED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'institutions',
      targetId: params.institution.id,
      details: `Updated institutional branding and policies for ${params.updates.name}`,
      authorizedUids: [params.institution.ownerUid],
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `institutions/${params.institution.id}`);
  }
}

export async function updateUserRoleInInstitution(params: {
  targetUser: UserProfile;
  newRole: UserRole;
  actor: UserProfile;
}) {
  if (params.targetUser.institutionId !== params.actor.institutionId && params.actor.role !== 'Platform Admin') {
    throw new Error('Cannot modify users belonging to another institution.');
  }
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      role: params.newRole,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'public_profiles', params.targetUser.uid), {
      role: params.newRole,
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.targetUser.institutionId,
      institutionOwnerUid: params.targetUser.institutionOwnerUid,
      action: 'USER_ROLE_UPDATED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'users',
      targetId: params.targetUser.uid,
      details: `Changed ${params.targetUser.fullName} role to ${params.newRole}`,
      authorizedUids: [params.targetUser.uid, params.actor.uid],
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }
}

// ------------------------------------------------------------------
// Club Applications & Head Approval Workflow
// ------------------------------------------------------------------
export async function submitClubApplication(params: {
  institution: Institution;
  applicant: UserProfile;
  clubName: string;
  category: string;
  description: string;
  logoUrl?: string;
  proposedPresidentName: string;
  facultyCoordinatorName?: string;
  facultyCoordinatorUid?: string;
  contactInfo?: string;
  reason: string;
}): Promise<string> {
  // Prevent duplicate active or pending club names in same institution
  const existingClubs = await getDocs(
    query(collection(db, 'clubs'), where('institutionId', '==', params.institution.id))
  );
  const normalizedTarget = params.clubName.trim().toLowerCase();
  const duplicateClub = existingClubs.docs.find(
    (d) => (d.data().name || '').trim().toLowerCase() === normalizedTarget && d.data().status !== 'rejected'
  );
  if (duplicateClub) {
    throw new Error(`A club named "${params.clubName}" already exists in this institution.`);
  }

  const ref = doc(collection(db, 'club_applications'));
  try {
    await setDoc(ref, {
      institutionId: params.institution.id,
      institutionOwnerUid: params.institution.ownerUid,
      applicantUid: params.applicant.uid,
      clubName: clamp(params.clubName, FIELD_LIMITS.NAME_MAX),
      category: clamp(params.category, 60),
      description: clamp(params.description, FIELD_LIMITS.CLUB_DESC_MAX),
      logoUrl: clamp(params.logoUrl, 500),
      proposedPresidentName: clamp(params.proposedPresidentName || params.applicant.fullName, FIELD_LIMITS.NAME_MAX),
      facultyCoordinatorName: clamp(params.facultyCoordinatorName || 'Pending Assignment', FIELD_LIMITS.NAME_MAX),
      facultyCoordinatorUid: clamp(params.facultyCoordinatorUid, 128),
      contactInfo: clamp(params.contactInfo, 200),
      reason: clamp(params.reason, 1000),
      status: 'pending',
      reviewedBy: '',
      reviewReason: '',
      clubId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      institutionId: params.institution.id,
      institutionOwnerUid: params.institution.ownerUid,
      userId: params.institution.ownerUid,
      title: `New Club Application: ${params.clubName}`,
      message: `${params.applicant.fullName} requested to establish "${params.clubName}" (${params.category}).`,
      category: 'club_application',
      createdBy: params.applicant.uid,
    });

    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `club_applications/${ref.id}`);
  }
}

export async function resubmitClubApplication(params: {
  application: ClubApplication;
  updates: {
    clubName: string;
    category: string;
    description: string;
    logoUrl?: string;
    proposedPresidentName: string;
    facultyCoordinatorName?: string;
    facultyCoordinatorUid?: string;
    contactInfo?: string;
    reason: string;
  };
}) {
  try {
    await updateDoc(doc(db, 'club_applications', params.application.id), {
      clubName: clamp(params.updates.clubName, FIELD_LIMITS.NAME_MAX),
      category: clamp(params.updates.category, 60),
      description: clamp(params.updates.description, FIELD_LIMITS.CLUB_DESC_MAX),
      logoUrl: clamp(params.updates.logoUrl, 500),
      proposedPresidentName: clamp(params.updates.proposedPresidentName, FIELD_LIMITS.NAME_MAX),
      presidentEmail: deleteField(),
      facultyCoordinatorName: clamp(params.updates.facultyCoordinatorName, FIELD_LIMITS.NAME_MAX),
      facultyCoordinatorUid: clamp(params.updates.facultyCoordinatorUid, 128),
      contactInfo: clamp(params.updates.contactInfo, 200),
      reason: clamp(params.updates.reason, 1000),
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_applications/${params.application.id}`);
  }
}

export async function reviewClubApplication(params: {
  application: ClubApplication;
  institution: Institution;
  decision: 'approved' | 'rejected' | 'changes_requested';
  reviewReason: string;
  actor: UserProfile;
}) {
  if ((params.decision === 'rejected' || params.decision === 'changes_requested') && params.reviewReason.trim().length < 3) {
    throw new Error('Please provide a clear reason or requested changes note.');
  }

  try {
    if (params.decision === 'approved') {
      const clubRef = doc(collection(db, 'clubs'));
      const clubId = clubRef.id;
      const batch = writeBatch(db);

      batch.update(doc(db, 'club_applications', params.application.id), {
        status: 'approved',
        reviewedBy: params.actor.uid,
        reviewReason: clamp(params.reviewReason || 'Approved by Institution Head', FIELD_LIMITS.REASON_MAX),
        clubId,
        presidentEmail: deleteField(),
        updatedAt: serverTimestamp(),
      });

      batch.set(clubRef, {
        institutionId: params.institution.id,
        institutionName: params.institution.name,
        institutionOwnerUid: params.institution.ownerUid,
        name: clamp(params.application.clubName, FIELD_LIMITS.NAME_MAX),
        description: clamp(params.application.description, FIELD_LIMITS.CLUB_DESC_MAX),
        category: clamp(params.application.category, 60),
        logoUrl: clamp(params.application.logoUrl, 500),
        facultyCoordinatorUid: clamp(params.application.facultyCoordinatorUid, 128),
        facultyCoordinatorName: clamp(params.application.facultyCoordinatorName || 'Pending Assignment', FIELD_LIMITS.NAME_MAX),
        presidentUid: params.application.applicantUid,
        presidentName: clamp(params.application.proposedPresidentName, FIELD_LIMITS.NAME_MAX),
        customPositions: [],
        status: 'approved',
        rejectionReason: '',
        memberCount: params.application.facultyCoordinatorUid && params.application.facultyCoordinatorUid !== params.application.applicantUid ? 2 : 1,
        createdBy: params.application.applicantUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const presidentMemberId = `${clubId}_${params.application.applicantUid}`;
      batch.set(doc(db, 'club_members', presidentMemberId), {
        institutionId: params.institution.id,
        institutionOwnerUid: params.institution.ownerUid,
        clubId,
        clubName: clamp(params.application.clubName, FIELD_LIMITS.NAME_MAX),
        userId: params.application.applicantUid,
        userName: clamp(params.application.proposedPresidentName, FIELD_LIMITS.NAME_MAX),
        userDepartment: '',
        userStudentId: '',
        position: 'President',
        permissions: createFullPermissions(),
        membershipStatus: 'active',
        assignedResponsibilities: 'Founding Club President & Owner',
        authorizedUids: uniqueUids([params.application.applicantUid, params.institution.ownerUid]),
        createdBy: params.actor.uid,
        joinedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (
        params.application.facultyCoordinatorUid &&
        params.application.facultyCoordinatorUid !== params.application.applicantUid
      ) {
        const facMemberId = `${clubId}_${params.application.facultyCoordinatorUid}`;
        batch.set(doc(db, 'club_members', facMemberId), {
          institutionId: params.institution.id,
          institutionOwnerUid: params.institution.ownerUid,
          clubId,
          clubName: clamp(params.application.clubName, FIELD_LIMITS.NAME_MAX),
          userId: params.application.facultyCoordinatorUid,
          userName: clamp(params.application.facultyCoordinatorName || 'Faculty Coordinator', FIELD_LIMITS.NAME_MAX),
          userDepartment: '',
          userStudentId: '',
          position: 'Faculty Coordinator',
          permissions: defaultPermissionsForPosition('Faculty Coordinator'),
          membershipStatus: 'active',
          assignedResponsibilities: 'Official Faculty Coordinator',
          authorizedUids: uniqueUids([params.application.applicantUid, params.application.facultyCoordinatorUid, params.institution.ownerUid]),
          createdBy: params.actor.uid,
          joinedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      await createNotification({
        institutionId: params.institution.id,
        institutionOwnerUid: params.institution.ownerUid,
        userId: params.application.applicantUid,
        title: `Club Approved: ${params.application.clubName}`,
        message: `Your club workspace is live and ready. You have been assigned as Club President.`,
        category: 'club_status',
        createdBy: params.actor.uid,
      });

      await writeAuditLog({
        institutionId: params.institution.id,
        institutionOwnerUid: params.institution.ownerUid,
        action: 'CLUB_APPLICATION_APPROVED',
        actorId: params.actor.uid,
        actorName: params.actor.fullName,
        targetCollection: 'club_applications',
        targetId: params.application.id,
        clubId,
        details: `Approved club "${params.application.clubName}" with President ${params.application.proposedPresidentName}`,
        authorizedUids: [params.application.applicantUid],
      });
    } else {
      await updateDoc(doc(db, 'club_applications', params.application.id), {
        status: params.decision,
        reviewedBy: params.actor.uid,
        reviewReason: clamp(params.reviewReason, FIELD_LIMITS.REASON_MAX),
        updatedAt: serverTimestamp(),
      });

      await createNotification({
        institutionId: params.institution.id,
        institutionOwnerUid: params.institution.ownerUid,
        userId: params.application.applicantUid,
        title:
          params.decision === 'rejected'
            ? `Club Application Declined: ${params.application.clubName}`
            : `Changes Requested: ${params.application.clubName}`,
        message: params.reviewReason,
        category: 'club_status',
        createdBy: params.actor.uid,
      });

      await writeAuditLog({
        institutionId: params.institution.id,
        institutionOwnerUid: params.institution.ownerUid,
        action: `CLUB_APPLICATION_${params.decision.toUpperCase()}`,
        actorId: params.actor.uid,
        actorName: params.actor.fullName,
        targetCollection: 'club_applications',
        targetId: params.application.id,
        details: `Set "${params.application.clubName}" application to ${params.decision}: ${params.reviewReason}`,
        authorizedUids: [params.application.applicantUid],
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_applications/${params.application.id}`);
  }
}

// ------------------------------------------------------------------
// Clubs & Dynamic Roles / Permissions / Invitations
// ------------------------------------------------------------------
export async function updateClubStatus(params: {
  club: Club;
  status: Club['status'];
  rejectionReason?: string;
  actor: UserProfile;
}) {
  try {
    await updateDoc(doc(db, 'clubs', params.club.id), {
      status: params.status,
      rejectionReason: clamp(params.rejectionReason, FIELD_LIMITS.REASON_MAX),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      userId: params.club.presidentUid,
      title: `Club ${params.status.toUpperCase()}: ${params.club.name}`,
      message: params.rejectionReason || `Club status updated to ${params.status}.`,
      category: 'club_status',
      createdBy: params.actor.uid,
    });

    await writeAuditLog({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      action: `CLUB_STATUS_${params.status.toUpperCase()}`,
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'clubs',
      targetId: params.club.id,
      clubId: params.club.id,
      details: `Updated club ${params.club.name} status to ${params.status}`,
      authorizedUids: [params.club.presidentUid, params.club.facultyCoordinatorUid || ''].filter(Boolean),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${params.club.id}`);
  }
}

export async function updateClubDetails(params: {
  club: Club;
  updates: {
    name: string;
    description: string;
    category: string;
    logoUrl?: string;
  };
}) {
  try {
    await updateDoc(doc(db, 'clubs', params.club.id), {
      name: clamp(params.updates.name, FIELD_LIMITS.NAME_MAX),
      description: clamp(params.updates.description, FIELD_LIMITS.CLUB_DESC_MAX),
      category: clamp(params.updates.category, 60),
      logoUrl: clamp(params.updates.logoUrl, 500),
      contactEmail: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${params.club.id}`);
  }
}

export async function addCustomClubPosition(club: Club, newPosition: string) {
  const clean = clamp(newPosition, 60);
  if (clean.length < 2) throw new Error('Position title must be at least 2 characters.');
  const existing = club.customPositions || [];
  if (existing.some((p) => p.toLowerCase() === clean.toLowerCase())) {
    throw new Error('This custom position already exists.');
  }
  try {
    await updateDoc(doc(db, 'clubs', club.id), {
      customPositions: [...existing, clean].slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${club.id}`);
  }
}

export async function assignClubFaculty(params: {
  club: Club;
  faculty: UserProfile;
  actor: UserProfile;
}) {
  if (params.faculty.institutionId !== params.club.institutionId) {
    throw new Error('Faculty Coordinator must belong to the same institution.');
  }
  try {
    await updateDoc(doc(db, 'clubs', params.club.id), {
      facultyCoordinatorUid: params.faculty.uid,
      facultyCoordinatorName: clamp(params.faculty.fullName, FIELD_LIMITS.NAME_MAX),
      updatedAt: serverTimestamp(),
    });

    const memberId = `${params.club.id}_${params.faculty.uid}`;
    await setDoc(doc(db, 'club_members', memberId), {
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      clubId: params.club.id,
      clubName: clamp(params.club.name, FIELD_LIMITS.NAME_MAX),
      userId: params.faculty.uid,
      userName: clamp(params.faculty.fullName, FIELD_LIMITS.NAME_MAX),
      userDepartment: clamp(params.faculty.department, FIELD_LIMITS.DEPT_MAX),
      userStudentId: clamp(params.faculty.studentId, FIELD_LIMITS.ROLL_MAX),
      position: 'Faculty Coordinator',
      permissions: defaultPermissionsForPosition('Faculty Coordinator'),
      membershipStatus: 'active',
      assignedResponsibilities: 'Official Faculty Coordinator',
      authorizedUids: uniqueUids([params.club.presidentUid, params.faculty.uid, params.club.institutionOwnerUid]),
      createdBy: params.actor.uid,
      joinedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      userId: params.faculty.uid,
      title: `Assigned to ${params.club.name}`,
      message: `You have been assigned as Faculty Coordinator for ${params.club.name}.`,
      category: 'club_assignment',
      createdBy: params.actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${params.club.id}`);
  }
}

export async function inviteClubMember(params: {
  club: Club;
  targetUser: UserProfile;
  position: string;
  permissions: ClubPermissions;
  responsibilities: string;
  authorizedUids: string[];
  actor: UserProfile;
  activateImmediately?: boolean;
}) {
  if (params.targetUser.institutionId !== params.club.institutionId) {
    throw new Error('Cannot invite a user from another institution.');
  }
  const memberId = `${params.club.id}_${params.targetUser.uid}`;
  const ref = doc(db, 'club_members', memberId);
  const token = `INV-${params.club.id.slice(0, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  try {
    const existingSnap = await getDoc(ref);
    const authList = uniqueUids([
      ...params.authorizedUids,
      params.club.presidentUid,
      params.club.facultyCoordinatorUid,
      params.club.institutionOwnerUid,
      params.targetUser.uid,
    ]);

    const membershipStatus = params.activateImmediately ? 'active' : 'invited';

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        position: clamp(params.position, 60),
        permissions: params.permissions,
        membershipStatus,
        inviteToken: token,
        assignedResponsibilities: clamp(params.responsibilities, 400),
        authorizedUids: authList,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        institutionId: params.club.institutionId,
        institutionOwnerUid: params.club.institutionOwnerUid,
        clubId: params.club.id,
        clubName: clamp(params.club.name, FIELD_LIMITS.NAME_MAX),
        userId: params.targetUser.uid,
        userName: clamp(params.targetUser.fullName, FIELD_LIMITS.NAME_MAX),
        userDepartment: clamp(params.targetUser.department, FIELD_LIMITS.DEPT_MAX),
        userStudentId: clamp(params.targetUser.studentId, FIELD_LIMITS.ROLL_MAX),
        position: clamp(params.position, 60),
        permissions: params.permissions,
        membershipStatus,
        inviteToken: token,
        assignedResponsibilities: clamp(params.responsibilities, 400),
        authorizedUids: authList,
        createdBy: params.actor.uid,
        ...(params.activateImmediately ? { joinedAt: serverTimestamp() } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await createNotification({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      userId: params.targetUser.uid,
      title: params.activateImmediately
        ? `Added to ${params.club.name}`
        : `Club Invitation: ${params.club.name}`,
      message: params.activateImmediately
        ? `${params.actor.fullName} added you as ${params.position} in ${params.club.name}.`
        : `${params.actor.fullName} invited you to join ${params.club.name} as ${params.position}. Accept in Notifications or Clubs.`,
      category: 'club_invitation',
      createdBy: params.actor.uid,
    });

    await writeAuditLog({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      action: 'CLUB_MEMBER_INVITED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'club_members',
      targetId: memberId,
      clubId: params.club.id,
      details: `Invited ${params.targetUser.fullName} to ${params.club.name} as ${params.position}`,
      authorizedUids: authList,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `club_members/${memberId}`);
  }
}

export async function respondToClubInvitation(params: {
  member: ClubMember;
  club?: Club;
  accept: boolean;
}) {
  try {
    await updateDoc(doc(db, 'club_members', params.member.id), {
      membershipStatus: params.accept ? 'active' : 'declined',
      ...(params.accept ? { joinedAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
    if (params.accept && params.club) {
      await updateDoc(doc(db, 'clubs', params.club.id), {
        memberCount: (params.club.memberCount || 1) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_members/${params.member.id}`);
  }
}

export async function updateClubMemberPermissions(params: {
  club: Club;
  member: ClubMember;
  allClubMembers: ClubMember[];
  position: string;
  permissions: ClubPermissions;
  responsibilities: string;
  actor: UserProfile;
}) {
  // Last-President Protection
  const activePresidents = params.allClubMembers.filter(
    (m) =>
      m.clubId === params.club.id &&
      m.membershipStatus === 'active' &&
      m.position.trim().toLowerCase() === 'president'
  );
  const isTargetDesignatedOwner = params.member.userId === params.club.presidentUid;
  const isDemotingPresident = params.position.trim().toLowerCase() !== 'president';

  if ((isTargetDesignatedOwner || (activePresidents.length <= 1 && params.member.position.toLowerCase() === 'president')) && isDemotingPresident) {
    throw new Error('Cannot demote the active Club President. Transfer President ownership first so the club is never ownerless.');
  }

  try {
    await updateDoc(doc(db, 'club_members', params.member.id), {
      position: clamp(params.position, 60),
      permissions: params.permissions,
      assignedResponsibilities: clamp(params.responsibilities, 400),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      action: 'CLUB_PERMISSIONS_UPDATED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'club_members',
      targetId: params.member.id,
      clubId: params.club.id,
      details: `Updated ${params.member.userName} position to ${params.position} with customized permissions`,
      authorizedUids: params.member.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_members/${params.member.id}`);
  }
}

export async function removeClubMember(params: {
  club: Club;
  member: ClubMember;
  allClubMembers: ClubMember[];
  actor: UserProfile;
}) {
  const activePresidents = params.allClubMembers.filter(
    (m) =>
      m.clubId === params.club.id &&
      m.membershipStatus === 'active' &&
      m.position.trim().toLowerCase() === 'president'
  );
  if (
    params.member.userId === params.club.presidentUid ||
    (params.member.position.trim().toLowerCase() === 'president' && activePresidents.length <= 1)
  ) {
    throw new Error('The active Club President cannot be removed. Clubs must always retain an active President.');
  }

  try {
    await updateDoc(doc(db, 'club_members', params.member.id), {
      membershipStatus: 'removed',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'clubs', params.club.id), {
      memberCount: Math.max(1, (params.club.memberCount || 1) - 1),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      action: 'CLUB_MEMBER_REMOVED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'club_members',
      targetId: params.member.id,
      clubId: params.club.id,
      details: `Removed ${params.member.userName} (${params.member.position}) from ${params.club.name}`,
      authorizedUids: params.member.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_members/${params.member.id}`);
  }
}

// ------------------------------------------------------------------
// Events & Practice Sessions
// ------------------------------------------------------------------
export async function createEvent(params: {
  club: Club;
  title: string;
  description: string;
  bannerUrl?: string;
  category: string;
  venue: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  registrationDeadline: string;
  maxParticipants: number;
  eventType: string;
  contactInfo?: string;
  instructions?: string;
  initialStatus: 'draft' | 'pending_approval' | 'registration_open';
  authorizedUids: string[];
  actor: UserProfile;
}): Promise<string> {
  const ref = doc(collection(db, 'events'));
  try {
    await setDoc(ref, {
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      title: clamp(params.title, FIELD_LIMITS.TITLE_MAX),
      description: clamp(params.description, FIELD_LIMITS.DESCRIPTION_MAX),
      bannerUrl: clamp(params.bannerUrl, 500),
      category: clamp(params.category, 60),
      clubId: params.club.id,
      clubName: clamp(params.club.name, FIELD_LIMITS.NAME_MAX),
      venue: clamp(params.venue, FIELD_LIMITS.VENUE_MAX),
      startDate: clamp(params.startDate, 40),
      endDate: clamp(params.endDate, 40),
      startTime: clamp(params.startTime || '09:00', 20),
      endTime: clamp(params.endTime || '17:00', 20),
      registrationDeadline: clamp(params.registrationDeadline, 40),
      maxParticipants: Math.max(1, Math.min(100000, Number(params.maxParticipants) || 100)),
      registeredCount: 0,
      waitlistCount: 0,
      eventType: clamp(params.eventType, 60),
      facultyCoordinatorUid: params.club.facultyCoordinatorUid || '',
      facultyCoordinatorName: params.club.facultyCoordinatorName || 'Unassigned',
      contactInfo: clamp(params.contactInfo, 200),
      instructions: clamp(params.instructions, 2000),
      status: params.initialStatus,
      rejectionReason: '',
      authorizedUids: uniqueUids([
        ...params.authorizedUids,
        params.club.presidentUid,
        params.club.facultyCoordinatorUid,
        params.club.institutionOwnerUid,
        params.actor.uid,
      ]),
      createdBy: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.initialStatus === 'pending_approval') {
      await createNotification({
        institutionId: params.club.institutionId,
        institutionOwnerUid: params.club.institutionOwnerUid,
        userId: params.club.institutionOwnerUid,
        title: `Event Approval Requested: ${params.title}`,
        message: `${params.club.name} submitted "${params.title}" for institutional approval.`,
        category: 'event_approval',
        createdBy: params.actor.uid,
      });
    }

    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${ref.id}`);
  }
}

export async function updateEventStatus(params: {
  event: CampusEvent;
  status: EventStatus;
  rejectionReason?: string;
  actor: UserProfile;
}) {
  try {
    await updateDoc(doc(db, 'events', params.event.id), {
      status: params.status,
      rejectionReason: clamp(params.rejectionReason, FIELD_LIMITS.REASON_MAX),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      userId: params.event.createdBy,
      title: `Event ${params.status.replace('_', ' ')}: ${params.event.title}`,
      message:
        params.rejectionReason ||
        `Event "${params.event.title}" status is now ${params.status.replace('_', ' ')}.`,
      category: 'event_status',
      createdBy: params.actor.uid,
    });

    await writeAuditLog({
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      action: `EVENT_STATUS_${params.status.toUpperCase()}`,
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'events',
      targetId: params.event.id,
      clubId: params.event.clubId,
      details: `Event "${params.event.title}" transitioned to ${params.status}`,
      authorizedUids: params.event.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${params.event.id}`);
  }
}

export async function deleteDraftEvent(event: CampusEvent) {
  if (event.status !== 'draft') {
    throw new Error('Only draft events can be deleted.');
  }
  try {
    await deleteDoc(doc(db, 'events', event.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `events/${event.id}`);
  }
}

export async function createPracticeSession(params: {
  event: CampusEvent;
  title: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  location: string;
  gpsLat: number;
  gpsLng: number;
  allowedRadiusMeters: number;
  requireGps?: boolean;
  sessionType: 'practice' | 'event_day';
  actor: UserProfile;
}): Promise<string> {
  const ref = doc(collection(db, 'practice_sessions'));
  try {
    await setDoc(ref, {
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      eventId: params.event.id,
      clubId: params.event.clubId,
      title: clamp(params.title, FIELD_LIMITS.TITLE_MAX),
      sessionDate: clamp(params.sessionDate, 30),
      startTime: clamp(params.startTime, 20),
      endTime: clamp(params.endTime, 20),
      location: clamp(params.location, FIELD_LIMITS.VENUE_MAX),
      gpsLat: Number(params.gpsLat) || 0,
      gpsLng: Number(params.gpsLng) || 0,
      allowedRadiusMeters: Math.max(10, Math.min(10000, Number(params.allowedRadiusMeters) || 150)),
      requireGps: Boolean(params.requireGps),
      sessionType: params.sessionType,
      status: 'scheduled',
      authorizedUids: uniqueUids([...params.event.authorizedUids, params.actor.uid]),
      createdBy: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `practice_sessions/${ref.id}`);
  }
}

export async function updateSessionStatus(
  session: PracticeSession,
  status: PracticeSession['status']
) {
  try {
    await updateDoc(doc(db, 'practice_sessions', session.id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `practice_sessions/${session.id}`);
  }
}

// ------------------------------------------------------------------
// Atomic Seat Registration & FIFO Waitlist Queue
// ------------------------------------------------------------------
export async function registerForEvent(params: {
  event: CampusEvent;
  student: UserProfile;
}): Promise<{ outcome: 'confirmed' | 'waitlisted'; registration?: EventRegistration; waitlist?: EventWaitlistEntry }> {
  if (params.student.institutionId !== params.event.institutionId) {
    throw new Error('Students can only register for events within their own institution.');
  }
  const regId = `${params.event.id}_${params.student.uid}`;
  const waitId = `${params.event.id}_${params.student.uid}`;
  const eventRef = doc(db, 'events', params.event.id);
  const regRef = doc(db, 'registrations', regId);
  const waitRef = doc(db, 'event_waitlist', waitId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists()) throw new Error('Event record not found.');
      const eventData = eventSnap.data() as Omit<CampusEvent, 'id'>;
      if (eventData.status !== 'registration_open') {
        throw new Error('Registration is currently closed for this event.');
      }

      const existingReg = await tx.get(regRef);
      if (existingReg.exists() && (existingReg.data() as EventRegistration).status === 'confirmed') {
        throw new Error('You already have a confirmed seat for this event.');
      }

      const existingWait = await tx.get(waitRef);
      if (existingWait.exists() && (existingWait.data() as EventWaitlistEntry).status === 'waiting') {
        throw new Error('You are already on the FIFO waitlist for this event.');
      }

      // If full -> add to FIFO waitlist
      if (eventData.registeredCount >= eventData.maxParticipants) {
        const nextWaitCount = (eventData.waitlistCount || 0) + 1;
        const waitData = {
          institutionId: eventData.institutionId,
          institutionOwnerUid: eventData.institutionOwnerUid,
          eventId: params.event.id,
          eventTitle: clamp(eventData.title, FIELD_LIMITS.TITLE_MAX),
          clubId: eventData.clubId,
          userId: params.student.uid,
          studentName: clamp(params.student.fullName, FIELD_LIMITS.NAME_MAX),
          studentId: clamp(params.student.studentId, FIELD_LIMITS.ROLL_MAX),
          studentDepartment: clamp(params.student.department, FIELD_LIMITS.DEPT_MAX),
          queueOrder: Date.now(),
          status: 'waiting' as const,
          authorizedUids: uniqueUids([...(eventData.authorizedUids || []), params.student.uid]),
          createdBy: params.student.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(waitRef, waitData);
        tx.update(eventRef, {
          waitlistCount: nextWaitCount,
          updatedAt: serverTimestamp(),
        });
        return { outcome: 'waitlisted' as const, waitlist: { id: waitId, ...waitData } as EventWaitlistEntry };
      }

      const nextSeat = (eventData.registeredCount || 0) + 1;
      const passCode = `PASS-${params.event.id.slice(0, 6).toUpperCase()}-${String(nextSeat).padStart(3, '0')}`;
      const regDocData = {
        institutionId: eventData.institutionId,
        institutionOwnerUid: eventData.institutionOwnerUid,
        eventId: params.event.id,
        eventTitle: clamp(eventData.title, FIELD_LIMITS.TITLE_MAX),
        clubId: eventData.clubId,
        userId: params.student.uid,
        studentName: clamp(params.student.fullName, FIELD_LIMITS.NAME_MAX),
        studentId: clamp(params.student.studentId, FIELD_LIMITS.ROLL_MAX),
        studentDepartment: clamp(params.student.department, FIELD_LIMITS.DEPT_MAX),
        seatNumber: nextSeat,
        status: 'confirmed' as const,
        passCode,
        authorizedUids: uniqueUids([...(eventData.authorizedUids || []), params.student.uid]),
        createdBy: params.student.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(regRef, regDocData);
      tx.update(eventRef, {
        registeredCount: nextSeat,
        updatedAt: serverTimestamp(),
      });

      return { outcome: 'confirmed' as const, registration: { id: regId, ...regDocData } as EventRegistration };
    });

    await createNotification({
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      userId: params.student.uid,
      title:
        result.outcome === 'confirmed'
          ? `Registration Confirmed: ${params.event.title}`
          : `Added to FIFO Waitlist: ${params.event.title}`,
      message:
        result.outcome === 'confirmed' && result.registration
          ? `Seat #${result.registration.seatNumber} reserved. Pass Code: ${result.registration.passCode}`
          : `All seats are filled. You have been placed in the FIFO waitlist queue.`,
      category: 'registration',
      createdBy: params.student.uid,
    });

    return result;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('already') || err.message.includes('currently closed'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `registrations/${regId}`);
  }
}

export async function cancelEventRegistration(registration: EventRegistration) {
  const eventRef = doc(db, 'events', registration.eventId);
  const regRef = doc(db, 'registrations', registration.id);
  try {
    await runTransaction(db, async (tx) => {
      const eventSnap = await tx.get(eventRef);
      const regSnap = await tx.get(regRef);
      if (!eventSnap.exists() || !regSnap.exists()) {
        throw new Error('Registration record not found.');
      }
      const eventData = eventSnap.data() as CampusEvent;
      const regData = regSnap.data() as EventRegistration;
      if (regData.status === 'cancelled') {
        throw new Error('Registration is already cancelled.');
      }
      tx.update(regRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      tx.update(eventRef, {
        registeredCount: Math.max(0, (eventData.registeredCount || 1) - 1),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${registration.id}`);
  }
}

export async function leaveEventWaitlist(entry: EventWaitlistEntry) {
  try {
    await updateDoc(doc(db, 'event_waitlist', entry.id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `event_waitlist/${entry.id}`);
  }
}

export async function promoteNextWaitlistedStudent(params: {
  event: CampusEvent;
  waitlistEntry: EventWaitlistEntry;
  actor: UserProfile;
}) {
  const eventRef = doc(db, 'events', params.event.id);
  const waitRef = doc(db, 'event_waitlist', params.waitlistEntry.id);
  const regRef = doc(db, 'registrations', `${params.event.id}_${params.waitlistEntry.userId}`);

  try {
    await runTransaction(db, async (tx) => {
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists()) throw new Error('Event not found.');
      const eventData = eventSnap.data() as CampusEvent;
      if (eventData.registeredCount >= eventData.maxParticipants) {
        throw new Error('Event is currently at maximum capacity.');
      }

      const nextSeat = (eventData.registeredCount || 0) + 1;
      const passCode = `PASS-${params.event.id.slice(0, 6).toUpperCase()}-${String(nextSeat).padStart(3, '0')}`;

      tx.update(waitRef, {
        status: 'promoted',
        updatedAt: serverTimestamp(),
      });

      tx.set(regRef, {
        institutionId: eventData.institutionId,
        institutionOwnerUid: eventData.institutionOwnerUid,
        eventId: params.event.id,
        eventTitle: eventData.title,
        clubId: eventData.clubId,
        userId: params.waitlistEntry.userId,
        studentName: params.waitlistEntry.studentName,
        studentId: params.waitlistEntry.studentId || '',
        studentDepartment: params.waitlistEntry.studentDepartment || '',
        seatNumber: nextSeat,
        status: 'confirmed',
        passCode,
        authorizedUids: uniqueUids([...eventData.authorizedUids, params.waitlistEntry.userId]),
        createdBy: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(eventRef, {
        registeredCount: nextSeat,
        waitlistCount: Math.max(0, (eventData.waitlistCount || 1) - 1),
        updatedAt: serverTimestamp(),
      });
    });

    await createNotification({
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      userId: params.waitlistEntry.userId,
      title: `Seat Promoted: ${params.event.title}`,
      message: `A seat opened up and you were promoted from the FIFO waitlist to Confirmed!`,
      category: 'registration',
      createdBy: params.actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `event_waitlist/${params.waitlistEntry.id}`);
  }
}

// ------------------------------------------------------------------
// Attendance Recording & Flag Review (Dual QR + Manual)
// ------------------------------------------------------------------
export async function recordAttendance(params: {
  session: PracticeSession;
  studentUid: string;
  studentName: string;
  studentId?: string;
  status: AttendanceStatus;
  verificationMethod: AttendanceMethod;
  flagReason?: string;
  distanceMeters?: number;
  qrTokenHash?: string;
  actor: UserProfile;
}) {
  const attendanceId = `${params.session.id}_${params.studentUid}`;
  const ref = doc(db, 'attendance', attendanceId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const prev = existingSnap.data() as AttendanceRecord;
      if (prev.status === 'present' && params.verificationMethod !== 'manual') {
        throw new Error('Attendance is already recorded as Present for this session.');
      }
      await updateDoc(ref, {
        status: params.status,
        flagReason: clamp(params.flagReason, 300),
        verificationMethod: params.verificationMethod,
        markedBy: params.actor.uid,
        markedByName: clamp(params.actor.fullName, FIELD_LIMITS.NAME_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        institutionId: params.session.institutionId,
        institutionOwnerUid: params.session.institutionOwnerUid,
        eventId: params.session.eventId,
        sessionId: params.session.id,
        sessionTitle: clamp(params.session.title, FIELD_LIMITS.TITLE_MAX),
        sessionType: params.session.sessionType,
        clubId: params.session.clubId,
        userId: params.studentUid,
        studentName: clamp(params.studentName, FIELD_LIMITS.NAME_MAX),
        studentId: clamp(params.studentId, FIELD_LIMITS.ROLL_MAX),
        status: params.status,
        flagReason: clamp(params.flagReason, 300),
        verificationMethod: params.verificationMethod,
        distanceMeters: typeof params.distanceMeters === 'number' ? params.distanceMeters : 0,
        qrTokenHash: clamp(params.qrTokenHash, 128),
        markedBy: params.actor.uid,
        markedByName: clamp(params.actor.fullName, FIELD_LIMITS.NAME_MAX),
        authorizedUids: uniqueUids([...params.session.authorizedUids, params.studentUid]),
        createdBy: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.verificationMethod === 'manual') {
      await writeAuditLog({
        institutionId: params.session.institutionId,
        institutionOwnerUid: params.session.institutionOwnerUid,
        action: 'MANUAL_ATTENDANCE_MARKED',
        actorId: params.actor.uid,
        actorName: params.actor.fullName,
        targetCollection: 'attendance',
        targetId: attendanceId,
        clubId: params.session.clubId,
        details: `Manual ${params.status} marked for ${params.studentName} in ${params.session.title}. Reason: ${params.flagReason || 'N/A'}`,
        authorizedUids: [...params.session.authorizedUids, params.studentUid],
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already recorded')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `attendance/${attendanceId}`);
  }
}

export async function reviewFlaggedAttendance(params: {
  record: AttendanceRecord;
  newStatus: 'present' | 'absent';
  reviewNote: string;
  actor: UserProfile;
}) {
  try {
    await updateDoc(doc(db, 'attendance', params.record.id), {
      status: params.newStatus,
      flagReason: clamp(params.reviewNote, 300),
      markedBy: params.actor.uid,
      markedByName: clamp(params.actor.fullName, FIELD_LIMITS.NAME_MAX),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.record.institutionId,
      institutionOwnerUid: params.record.institutionOwnerUid,
      action: `FLAGGED_ATTENDANCE_${params.newStatus.toUpperCase()}`,
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'attendance',
      targetId: params.record.id,
      clubId: params.record.clubId,
      details: `Reviewed record for ${params.record.studentName}: set to ${params.newStatus}. Note: ${params.reviewNote}`,
      authorizedUids: params.record.authorizedUids,
    });

    await createNotification({
      institutionId: params.record.institutionId,
      institutionOwnerUid: params.record.institutionOwnerUid,
      userId: params.record.userId,
      title: `Attendance Reviewed: ${params.record.sessionTitle}`,
      message: `Your attendance was updated to ${params.newStatus.toUpperCase()}.`,
      category: 'attendance',
      createdBy: params.actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${params.record.id}`);
  }
}

// ------------------------------------------------------------------
// Digital Certificates (Issue, Reissue, Revoke, Public Verify)
// ------------------------------------------------------------------
export async function issueCertificateRecord(params: {
  certificateCode: string;
  institution: Institution | null;
  event: CampusEvent;
  studentUid: string;
  studentName: string;
  attendancePercentage: number;
  achievementText?: string;
  actor: UserProfile;
}) {
  const ref = doc(db, 'certificates', params.certificateCode);
  const issueDate = new Date().toISOString().split('T')[0];
  const instName = params.institution?.name || params.actor.institutionName || 'CEMS Partner Institution';
  const instLogo = params.institution?.logoUrl || '';

  try {
    await setDoc(ref, {
      institutionId: params.event.institutionId,
      institutionName: clamp(instName, FIELD_LIMITS.INST_NAME_MAX),
      institutionLogoUrl: clamp(instLogo, 500),
      institutionOwnerUid: params.event.institutionOwnerUid,
      certificateCode: params.certificateCode,
      eventId: params.event.id,
      eventTitle: clamp(params.event.title, FIELD_LIMITS.TITLE_MAX),
      clubId: params.event.clubId,
      clubName: clamp(params.event.clubName, FIELD_LIMITS.NAME_MAX),
      userId: params.studentUid,
      studentName: clamp(params.studentName, FIELD_LIMITS.NAME_MAX),
      achievementText: clamp(
        params.achievementText ||
          params.institution?.policies?.certificateTagline ||
          'For active participation and satisfying all institutional attendance eligibility requirements.',
        400
      ),
      issueDate,
      reissuedCount: 0,
      status: 'valid',
      revokedReason: '',
      attendancePercentage: Number(params.attendancePercentage) || 100,
      authorizedUids: uniqueUids([...params.event.authorizedUids, params.studentUid]),
      createdBy: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      userId: params.studentUid,
      title: `Certificate Issued: ${params.event.title}`,
      message: `Certificate ID ${params.certificateCode} is now available for PDF download and verification.`,
      category: 'certificate',
      createdBy: params.actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `certificates/${params.certificateCode}`);
  }
}

export async function reissueCertificate(params: {
  certificate: CertificateRecord;
  actor: UserProfile;
}) {
  const issueDate = new Date().toISOString().split('T')[0];
  try {
    await updateDoc(doc(db, 'certificates', params.certificate.id), {
      status: 'valid',
      revokedReason: '',
      issueDate,
      reissuedCount: (params.certificate.reissuedCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.certificate.institutionId,
      institutionOwnerUid: params.certificate.institutionOwnerUid,
      action: 'CERTIFICATE_REISSUED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'certificates',
      targetId: params.certificate.id,
      clubId: params.certificate.clubId,
      details: `Reissued certificate ${params.certificate.certificateCode} for ${params.certificate.studentName}`,
      authorizedUids: params.certificate.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `certificates/${params.certificate.id}`);
  }
}

export async function revokeCertificate(params: {
  certificate: CertificateRecord;
  reason: string;
  actor: UserProfile;
}) {
  try {
    await updateDoc(doc(db, 'certificates', params.certificate.id), {
      status: 'revoked',
      revokedReason: clamp(params.reason, 300),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.certificate.institutionId,
      institutionOwnerUid: params.certificate.institutionOwnerUid,
      action: 'CERTIFICATE_REVOKED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'certificates',
      targetId: params.certificate.id,
      clubId: params.certificate.clubId,
      details: `Revoked ${params.certificate.certificateCode}: ${params.reason}`,
      authorizedUids: params.certificate.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `certificates/${params.certificate.id}`);
  }
}

export async function verifyPublicCertificate(certificateCode: string): Promise<CertificateRecord | null> {
  const cleanCode = certificateCode.trim();
  if (!cleanCode || !/^[a-zA-Z0-9_-]+$/.test(cleanCode)) return null;
  try {
    const snap = await getDoc(doc(db, 'certificates', cleanCode));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<CertificateRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `certificates/${cleanCode}`);
  }
}

// ------------------------------------------------------------------
// Announcements
// ------------------------------------------------------------------
export async function publishAnnouncement(params: {
  club: Club;
  event?: CampusEvent;
  title: string;
  body: string;
  priority: AnnouncementItem['priority'];
  authorizedUids: string[];
  recipientUids?: string[];
  actor: UserProfile;
}) {
  const ref = doc(collection(db, 'announcements'));
  try {
    await setDoc(ref, {
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      clubId: params.club.id,
      clubName: clamp(params.club.name, FIELD_LIMITS.NAME_MAX),
      eventId: params.event?.id || '',
      eventTitle: clamp(params.event?.title, FIELD_LIMITS.TITLE_MAX),
      title: clamp(params.title, FIELD_LIMITS.TITLE_MAX),
      body: clamp(params.body, 2000),
      priority: params.priority,
      isPublished: true,
      authorizedUids: uniqueUids([...params.authorizedUids, params.club.presidentUid, params.actor.uid]),
      createdBy: params.actor.uid,
      createdByName: clamp(params.actor.fullName, FIELD_LIMITS.NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.recipientUids && params.recipientUids.length > 0) {
      const uniqueRecipients = Array.from(new Set(params.recipientUids)).slice(0, 40);
      await Promise.all(
        uniqueRecipients.map((uid) =>
          createNotification({
            institutionId: params.club.institutionId,
            institutionOwnerUid: params.club.institutionOwnerUid,
            userId: uid,
            title: `[${params.club.name}] ${params.title}`,
            message: params.body.slice(0, 260),
            category: 'announcement',
            createdBy: params.actor.uid,
          })
        )
      );
    }

    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${ref.id}`);
  }
}

export async function updateAnnouncement(params: {
  announcement: AnnouncementItem;
  title: string;
  body: string;
  priority: AnnouncementItem['priority'];
}) {
  try {
    await updateDoc(doc(db, 'announcements', params.announcement.id), {
      title: clamp(params.title, FIELD_LIMITS.TITLE_MAX),
      body: clamp(params.body, 2000),
      priority: params.priority,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `announcements/${params.announcement.id}`);
  }
}

export async function deleteAnnouncement(announcementId: string) {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${announcementId}`);
  }
}

// ------------------------------------------------------------------
// Club Finance (Append-only with Correction Entries)
// ------------------------------------------------------------------
export async function addClubFinanceEntry(params: {
  club: Club;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  description: string;
  transactionDate: string;
  paymentMethod: string;
  receiptNote?: string;
  isCorrection?: boolean;
  correctsTransactionId?: string;
  authorizedUids: string[];
  actor: UserProfile;
}) {
  const ref = doc(collection(db, 'club_finance'));
  try {
    await setDoc(ref, {
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      clubId: params.club.id,
      type: params.type,
      category: clamp(params.category, 60),
      amount: Math.max(0.01, Number(params.amount)),
      description: clamp(params.description, FIELD_LIMITS.FINANCE_DESC_MAX),
      transactionDate: clamp(params.transactionDate, 30),
      paymentMethod: clamp(params.paymentMethod, 40),
      receiptNote: clamp(params.receiptNote, 300),
      isCorrection: Boolean(params.isCorrection),
      correctsTransactionId: clamp(params.correctsTransactionId, 128),
      authorizedUids: uniqueUids([...params.authorizedUids, params.club.presidentUid, params.actor.uid]),
      createdBy: params.actor.uid,
      createdByName: clamp(params.actor.fullName, FIELD_LIMITS.NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      institutionId: params.club.institutionId,
      institutionOwnerUid: params.club.institutionOwnerUid,
      action: params.isCorrection ? 'FINANCE_CORRECTION_LOGGED' : 'FINANCE_ENTRY_ADDED',
      actorId: params.actor.uid,
      actorName: params.actor.fullName,
      targetCollection: 'club_finance',
      targetId: ref.id,
      clubId: params.club.id,
      details: `${params.type.toUpperCase()} $${params.amount} (${params.category}): ${params.description}`,
      authorizedUids: params.authorizedUids,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `club_finance/${ref.id}`);
  }
}

// ------------------------------------------------------------------
// Event Feedback (Prevent Duplicates via Document ID)
// ------------------------------------------------------------------
export async function submitEventFeedback(params: {
  event: CampusEvent;
  student: UserProfile;
  overallRating: number;
  organizationRating: number;
  qualityRating: number;
  writtenFeedback: string;
}) {
  const feedbackId = `${params.event.id}_${params.student.uid}`;
  const ref = doc(db, 'feedback', feedbackId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      throw new Error('You have already submitted feedback for this event.');
    }
    await setDoc(ref, {
      institutionId: params.event.institutionId,
      institutionOwnerUid: params.event.institutionOwnerUid,
      eventId: params.event.id,
      clubId: params.event.clubId,
      userId: params.student.uid,
      studentName: clamp(params.student.fullName, FIELD_LIMITS.NAME_MAX),
      overallRating: Math.min(5, Math.max(1, Number(params.overallRating))),
      organizationRating: Math.min(5, Math.max(1, Number(params.organizationRating))),
      qualityRating: Math.min(5, Math.max(1, Number(params.qualityRating))),
      writtenFeedback: clamp(params.writtenFeedback, FIELD_LIMITS.FEEDBACK_MAX),
      authorizedUids: uniqueUids([...params.event.authorizedUids, params.student.uid]),
      createdBy: params.student.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already submitted')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `feedback/${feedbackId}`);
  }
}

// ------------------------------------------------------------------
// Institution Demo Seeder (Scoped Strictly to Head's Institution)
// ------------------------------------------------------------------
export async function seedInstitutionDemoRecords(
  institution: Institution,
  headProfile: UserProfile
): Promise<{ created: boolean; message: string }> {
  try {
    const clubsSnap = await getDocs(
      query(collection(db, 'clubs'), where('institutionId', '==', institution.id))
    );
    if (!clubsSnap.empty) {
      return { created: false, message: 'Clubs already exist inside this institution.' };
    }

    const batch = writeBatch(db);
    const uid = headProfile.uid;
    const instId = institution.id;
    const ownerUid = institution.ownerUid;

    const club1Id = `${instId}_tech_club`;
    const club2Id = `${instId}_cultural_club`;
    const club3Id = `${instId}_sports_club`;

    batch.set(doc(db, 'clubs', club1Id), {
      institutionId: instId,
      institutionName: institution.name,
      institutionOwnerUid: ownerUid,
      name: 'Technical & Computing Society',
      description: 'Advancing algorithmic systems, full-stack workshops, hackathons, and open-source engineering.',
      category: 'Technical',
      logoUrl: '/src/assets/images/campus_crest_emblem_1795786385799.jpg',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      presidentUid: uid,
      presidentName: headProfile.fullName,
      customPositions: ['Event Manager', 'Technical Head'],
      status: 'approved',
      rejectionReason: '',
      memberCount: 24,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'clubs', club2Id), {
      institutionId: instId,
      institutionName: institution.name,
      institutionOwnerUid: ownerUid,
      name: 'Cultural & Arts Guild',
      description: 'Hosting annual performing arts festivals, design exhibitions, and interdisciplinary symposiums.',
      category: 'Cultural',
      logoUrl: '/src/assets/images/event_cultural_symposium_1795786383991.jpg',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      presidentUid: uid,
      presidentName: headProfile.fullName,
      customPositions: ['Media Head'],
      status: 'approved',
      rejectionReason: '',
      memberCount: 18,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'clubs', club3Id), {
      institutionId: instId,
      institutionName: institution.name,
      institutionOwnerUid: ownerUid,
      name: 'Autonomous Robotics Society',
      description: 'Designing LiDAR rovers, embedded control systems, and competitive engineering showcases.',
      category: 'Technical',
      logoUrl: '/src/assets/images/event_robotics_expo_1795786385810.jpg',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      presidentUid: uid,
      presidentName: headProfile.fullName,
      customPositions: [],
      status: 'approved',
      rejectionReason: '',
      memberCount: 15,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    [club1Id, club2Id, club3Id].forEach((cid, idx) => {
      const names = ['Technical & Computing Society', 'Cultural & Arts Guild', 'Autonomous Robotics Society'];
      batch.set(doc(db, 'club_members', `${cid}_${uid}`), {
        institutionId: instId,
        institutionOwnerUid: ownerUid,
        clubId: cid,
        clubName: names[idx],
        userId: uid,
        userName: headProfile.fullName,
        userDepartment: headProfile.department || 'Administration',
        userStudentId: headProfile.studentId || 'HEAD-01',
        position: 'President',
        permissions: createFullPermissions(),
        membershipStatus: 'active',
        assignedResponsibilities: 'Institution Head & Founding Oversight',
        authorizedUids: [uid],
        createdBy: uid,
        joinedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Pending application sample
    batch.set(doc(db, 'club_applications', `${instId}_app_literary`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      applicantUid: uid,
      clubName: 'Literary & Debate Society',
      category: 'Literary',
      description: 'Parliamentary debate training, campus editorial journal, and inter-college literary symposiums.',
      logoUrl: '',
      proposedPresidentName: headProfile.fullName,
      facultyCoordinatorName: 'Pending Faculty Assignment',
      facultyCoordinatorUid: '',
      contactInfo: institution.contactNumber || 'Student Activities Desk',
      reason: 'Establish a structured debate and publication forum for students across all departments.',
      status: 'pending',
      reviewedBy: '',
      reviewReason: '',
      clubId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Events
    const ev1Id = `${instId}_evt_webdev_workshop`;
    const ev2Id = `${instId}_evt_robotics_expo`;
    const ev3Id = `${instId}_evt_cultural_symposium`;

    batch.set(doc(db, 'events', ev1Id), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      title: 'Web Systems & Algorithmic Hackathon 2026',
      description: 'Multi-session engineering sprint covering full-stack architecture, practice labs, and final hackathon showcase.',
      bannerUrl: '/src/assets/images/event_hackathon_1795786384154.jpg',
      category: 'Technical',
      clubId: club1Id,
      clubName: 'Technical & Computing Society',
      venue: 'Innovation Pavilion · Auditorium A',
      startDate: '2026-12-12',
      endDate: '2026-12-13',
      startTime: '09:30',
      endTime: '17:30',
      registrationDeadline: '2026-12-10',
      maxParticipants: 120,
      registeredCount: 0,
      waitlistCount: 0,
      eventType: 'Workshop & Hackathon',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      contactInfo: institution.contactNumber || 'Campus Event Desk',
      instructions: 'Minimum 75% practice session attendance plus Event Day check-in required for verified digital certificate.',
      status: 'registration_open',
      rejectionReason: '',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'events', ev2Id), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      title: 'Autonomous Rover & Embedded Systems Expo',
      description: 'Field demonstrations of student-built LiDAR rovers, sensor telemetry, and hardware engineering prototypes.',
      bannerUrl: '/src/assets/images/event_robotics_expo_1795786385810.jpg',
      category: 'Technical',
      clubId: club3Id,
      clubName: 'Autonomous Robotics Society',
      venue: 'Engineering Block · Robotics Lab 301',
      startDate: '2026-12-19',
      endDate: '2026-12-19',
      startTime: '10:00',
      endTime: '16:00',
      registrationDeadline: '2026-12-17',
      maxParticipants: 80,
      registeredCount: 0,
      waitlistCount: 0,
      eventType: 'Exhibition',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      contactInfo: institution.contactNumber || 'Campus Event Desk',
      instructions: 'Mandatory lab safety orientation prior to hardware arena testing.',
      status: 'registration_open',
      rejectionReason: '',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'events', ev3Id), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      title: 'Annual Cultural & Performing Arts Night',
      description: 'Inter-departmental cultural celebration featuring stage performances, design showcases, and community awards.',
      bannerUrl: '/src/assets/images/event_cultural_symposium_1795786383991.jpg',
      category: 'Cultural',
      clubId: club2Id,
      clubName: 'Cultural & Arts Guild',
      venue: 'Central Amphitheatre',
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      startTime: '17:00',
      endTime: '21:00',
      registrationDeadline: '2026-12-20',
      maxParticipants: 250,
      registeredCount: 0,
      waitlistCount: 0,
      eventType: 'Festival',
      facultyCoordinatorUid: uid,
      facultyCoordinatorName: headProfile.fullName,
      contactInfo: institution.contactNumber || 'Campus Event Desk',
      instructions: 'Carry student QR pass for rapid gate entry.',
      status: 'registration_open',
      rejectionReason: '',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Sessions for ev1
    batch.set(doc(db, 'practice_sessions', `${instId}_sess_p1`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      eventId: ev1Id,
      clubId: club1Id,
      title: 'Practice Day 1: Data Structures & Architecture',
      sessionDate: '2026-12-05',
      startTime: '15:00',
      endTime: '17:00',
      location: 'CS Lab 204',
      gpsLat: 0,
      gpsLng: 0,
      allowedRadiusMeters: 200,
      requireGps: false,
      sessionType: 'practice',
      status: 'active',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'practice_sessions', `${instId}_sess_p2`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      eventId: ev1Id,
      clubId: club1Id,
      title: 'Practice Day 2: API & Database Workshop',
      sessionDate: '2026-12-08',
      startTime: '15:00',
      endTime: '17:00',
      location: 'CS Lab 204',
      gpsLat: 0,
      gpsLng: 0,
      allowedRadiusMeters: 200,
      requireGps: false,
      sessionType: 'practice',
      status: 'scheduled',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'practice_sessions', `${instId}_sess_eventday`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      eventId: ev1Id,
      clubId: club1Id,
      title: 'Final Event Day Check-In',
      sessionDate: '2026-12-12',
      startTime: '09:30',
      endTime: '17:30',
      location: 'Innovation Pavilion · Auditorium A',
      gpsLat: 0,
      gpsLng: 0,
      allowedRadiusMeters: 250,
      requireGps: false,
      sessionType: 'event_day',
      status: 'active',
      authorizedUids: [uid],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Announcement & Finance sample
    batch.set(doc(db, 'announcements', `${instId}_ann_welcome`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      clubId: club1Id,
      clubName: 'Technical & Computing Society',
      eventId: ev1Id,
      eventTitle: 'Web Systems & Algorithmic Hackathon 2026',
      title: 'Practice Lab 1 Schedule & QR Check-In Instructions',
      body: 'Students registered for the Web Systems & Algorithmic Hackathon can check in using either the 10-second rotating QR displayed at Lab 204 or by showing their personal My QR Pass.',
      priority: 'schedule_update',
      isPublished: true,
      authorizedUids: [uid],
      createdBy: uid,
      createdByName: headProfile.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'club_finance', `${instId}_fin_grant`), {
      institutionId: instId,
      institutionOwnerUid: ownerUid,
      clubId: club1Id,
      type: 'income',
      category: 'Institutional Grant',
      amount: 3200,
      description: 'Annual student activities budget allocation',
      transactionDate: '2026-11-01',
      paymentMethod: 'Institutional Transfer',
      receiptNote: 'REF-2026-01',
      isCorrection: false,
      correctsTransactionId: '',
      authorizedUids: [uid],
      createdBy: uid,
      createdByName: headProfile.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      created: true,
      message: `Sample clubs, events, sessions, announcement, and ledger created for ${institution.name}.`,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'clubs');
  }
}

export async function purgeLegacyFirestoreEmailFields(params: {
  institutionId: string;
  clubs: Club[];
  clubApplications: ClubApplication[];
}) {
  try {
    const batch = writeBatch(db);
    let dirty = 0;

    for (const club of params.clubs) {
      if ('contactEmail' in (club as unknown as Record<string, unknown>)) {
        batch.update(doc(db, 'clubs', club.id), {
          contactEmail: deleteField(),
          updatedAt: serverTimestamp(),
        });
        dirty += 1;
      }
    }

    for (const app of params.clubApplications) {
      if ('presidentEmail' in (app as unknown as Record<string, unknown>)) {
        batch.update(doc(db, 'club_applications', app.id), {
          presidentEmail: deleteField(),
          updatedAt: serverTimestamp(),
        });
        dirty += 1;
      }
    }

    const userSnap = await getDocs(
      query(collection(db, 'users'), where('institutionId', '==', params.institutionId))
    );
    for (const d of userSnap.docs) {
      if ('email' in d.data()) {
        batch.update(d.ref, {
          email: deleteField(),
          updatedAt: serverTimestamp(),
        });
        dirty += 1;
      }
    }

    if (dirty > 0) {
      await batch.commit();
    }
  } catch {
    // Non-blocking legacy cleanup
  }
}
