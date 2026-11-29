import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { College, CollegeType, RosterInvite } from '../../lib/types';
import { rosterInviteDocId } from '../../lib/csv';

function randomCodeSuffix(len: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function buildCollegeJoinCode(collegeName: string): string {
  const letters = collegeName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'CEMS';
  return `${letters}-${randomCodeSuffix(4)}`;
}

export async function lookupActiveCollegeByCode(joinCode: string): Promise<College | null> {
  const normalized = joinCode.trim().toUpperCase();
  if (normalized.length < 4) return null;

  try {
    const snap = await getDocs(
      query(
        collection(db, 'colleges'),
        where('joinCode', '==', normalized),
        where('status', '==', 'active'),
        limit(1)
      )
    );
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<College, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'colleges');
  }
}

export async function findMatchingRosterInvite(
  institutionId: string,
  email: string
): Promise<RosterInvite | null> {
  if (!email) return null;
  const inviteId = await rosterInviteDocId(institutionId, email);
  try {
    const snap = await getDoc(doc(db, 'roster_invites', inviteId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<RosterInvite, 'id'>) };
  } catch {
    return null;
  }
}

export interface JoinCollegeInput {
  uid: string;
  email: string;
  fullName: string;
  college: College;
  department?: string;
  rollNumber?: string;
  year?: string;
  rosterInviteId?: string;
}

export async function joinApprovedCollege(input: JoinCollegeInput): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    fullName: input.fullName.trim(),
    institutionId: input.college.institutionId,
    institutionName: input.college.name,
    collegeAdminUid: input.college.adminUid,
    role: 'student',
    department: (input.department || '').trim(),
    rollNumber: (input.rollNumber || '').trim(),
    year: (input.year || '').trim(),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'directory_profiles', input.uid), {
    uid: input.uid,
    fullName: input.fullName.trim(),
    institutionId: input.college.institutionId,
    collegeAdminUid: input.college.adminUid,
    role: 'student',
    department: (input.department || '').trim(),
    rollNumber: (input.rollNumber || '').trim(),
    year: (input.year || '').trim(),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  if (input.rosterInviteId) {
    batch.update(doc(db, 'roster_invites', input.rosterInviteId), {
      status: 'claimed',
      claimedByUid: input.uid,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.uid}`);
  }
}

export interface RegisterCollegeInput {
  uid: string;
  email: string;
  adminName: string;
  collegeName: string;
  collegeType: CollegeType;
  officialEmail: string;
  contactNumber: string;
  address: string;
  website?: string;
}

export async function submitCollegeOnboarding(input: RegisterCollegeInput): Promise<string> {
  const slug = input.collegeName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12) || 'college';
  const institutionId = `col_${slug}_${randomCodeSuffix(6).toLowerCase()}`;
  const joinCode = buildCollegeJoinCode(input.collegeName);
  const now = serverTimestamp();

  const batch = writeBatch(db);

  batch.set(doc(db, 'colleges', institutionId), {
    institutionId,
    name: input.collegeName.trim(),
    type: input.collegeType,
    officialEmail: input.officialEmail.trim().toLowerCase(),
    contactNumber: input.contactNumber.trim(),
    address: input.address.trim(),
    website: (input.website || '').trim(),
    joinCode,
    adminUid: input.uid,
    adminName: input.adminName.trim(),
    status: 'pending',
    statusReason: 'Awaiting Platform Admin verification.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    fullName: input.adminName.trim(),
    institutionId,
    institutionName: input.collegeName.trim(),
    collegeAdminUid: input.uid,
    role: 'college_admin',
    department: 'Administration',
    rollNumber: '',
    year: '',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'directory_profiles', input.uid), {
    uid: input.uid,
    fullName: input.adminName.trim(),
    institutionId,
    collegeAdminUid: input.uid,
    role: 'college_admin',
    department: 'Administration',
    rollNumber: '',
    year: '',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  const auditRef = doc(collection(db, 'audit_logs'));
  batch.set(auditRef, {
    institutionId,
    collegeAdminUid: input.uid,
    actorUid: input.uid,
    actorName: input.adminName.trim(),
    action: 'college.submitted',
    targetCollection: 'colleges',
    targetId: institutionId,
    details: `Submitted ${input.collegeName.trim()} (${joinCode}) for Platform Admin approval.`,
    createdAt: now,
  });

  try {
    await batch.commit();
    return joinCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `colleges/${institutionId}`);
  }
}
