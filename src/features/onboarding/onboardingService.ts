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
  const institutionId = (input.college?.institutionId || '').trim();
  const collegeAdminUid = (input.college?.adminUid || '').trim();
  const institutionName = (input.college?.name || '').trim();
  const email = (input.email || '').trim().toLowerCase();
  const fullName = (input.fullName || '').trim();

  if (!institutionId || !collegeAdminUid) {
    throw new Error('Selected college is missing administrator metadata.');
  }
  if (email.length < 3 || email.length > 160) {
    throw new Error('A verified email address is required.');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('Full name must be between 2 and 120 characters.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    email,
    fullName,
    institutionId,
    institutionName,
    collegeAdminUid,
    role: 'student',
    department: (input.department || '').trim().slice(0, 80),
    rollNumber: (input.rollNumber || '').trim().slice(0, 40),
    year: (input.year || '').trim().slice(0, 20),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'directory_profiles', input.uid), {
    uid: input.uid,
    fullName,
    institutionId,
    collegeAdminUid,
    role: 'student',
    department: (input.department || '').trim().slice(0, 80),
    rollNumber: (input.rollNumber || '').trim().slice(0, 40),
    year: (input.year || '').trim().slice(0, 20),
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
  const collegeName = (input.collegeName || '').trim();
  const adminName = (input.adminName || '').trim();
  const email = (input.email || '').trim().toLowerCase();
  const officialEmail = (input.officialEmail || '').trim().toLowerCase();
  const contactNumber = (input.contactNumber || '').trim();
  const address = (input.address || '').trim();
  const website = (input.website || '').trim();

  if (!input.uid) {
    throw new Error('Missing authenticated user ID.');
  }
  if (email.length < 3 || email.length > 160) {
    throw new Error('A verified account email is required.');
  }
  if (collegeName.length < 2 || collegeName.length > 140) {
    throw new Error('College name must be between 2 and 140 characters.');
  }
  if (adminName.length < 2 || adminName.length > 120) {
    throw new Error('Admin name must be between 2 and 120 characters.');
  }
  if (officialEmail.length < 3 || officialEmail.length > 160) {
    throw new Error('Official email must be between 3 and 160 characters.');
  }
  if (contactNumber.length < 5 || contactNumber.length > 40) {
    throw new Error('Contact number must be between 5 and 40 characters.');
  }
  if (address.length < 3 || address.length > 300) {
    throw new Error('Campus address must be between 3 and 300 characters.');
  }
  if (website.length > 250) {
    throw new Error('Website URL must be 250 characters or less.');
  }

  const slug = collegeName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12) || 'college';
  const institutionId = `col_${slug}_${randomCodeSuffix(6).toLowerCase()}`;
  const joinCode = buildCollegeJoinCode(collegeName);
  const now = serverTimestamp();

  const batch = writeBatch(db);

  batch.set(doc(db, 'colleges', institutionId), {
    institutionId,
    name: collegeName,
    type: input.collegeType,
    officialEmail,
    contactNumber,
    address,
    website,
    joinCode,
    adminUid: input.uid,
    adminName,
    status: 'pending',
    statusReason: 'Awaiting Platform Admin verification.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    email,
    fullName: adminName,
    institutionId,
    institutionName: collegeName,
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
    fullName: adminName,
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
    actorName: adminName,
    action: 'college.submitted',
    targetCollection: 'colleges',
    targetId: institutionId,
    details: `Submitted ${collegeName} (${joinCode}) for Platform Admin approval.`.slice(0, 500),
    createdAt: now,
  });

  try {
    await batch.commit();
    return joinCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `colleges/${institutionId}`);
  }
}
