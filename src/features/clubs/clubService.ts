import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  Club,
  ClubCategory,
  ClubMember,
  ClubPermission,
  ClubPosition,
  ClubStatus,
  UserProfile,
} from '../../lib/types';

export async function fetchCollegeClubs(institutionId: string): Promise<Club[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'clubs'),
        where('institutionId', '==', institutionId),
        limit(50)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Club, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clubs');
  }
}

export async function fetchCollegeClubMembers(institutionId: string): Promise<ClubMember[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'club_members'),
        where('institutionId', '==', institutionId),
        limit(120)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClubMember, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'club_members');
  }
}

export interface CreateClubInput {
  profile: UserProfile;
  name: string;
  category: ClubCategory;
  description: string;
  approveImmediately: boolean;
}

export async function createClubApplication(input: CreateClubInput): Promise<string> {
  const { profile } = input;
  const name = input.name.trim().slice(0, 120);
  const description = input.description.trim().slice(0, 800);
  if (name.length < 2) throw new Error('Club name must be at least 2 characters.');
  if (description.length < 5) throw new Error('Description must be at least 5 characters.');
  if (!profile.institutionId || !profile.collegeAdminUid) {
    throw new Error('Missing college context.');
  }

  const clubRef = doc(collection(db, 'clubs'));
  const clubId = clubRef.id;
  const membershipId = `${clubId}_${profile.uid}`;
  const now = serverTimestamp();
  const isPrivileged =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';
  const status: ClubStatus = isPrivileged && input.approveImmediately ? 'active' : 'pending';

  const batch = writeBatch(db);
  batch.set(clubRef, {
    clubId,
    institutionId: profile.institutionId,
    collegeAdminUid: profile.collegeAdminUid,
    name,
    category: input.category,
    description,
    leadUid: profile.uid,
    leadName: profile.fullName.trim().slice(0, 120),
    facultyAdvisorUid: profile.role === 'faculty_coordinator' ? profile.uid : '',
    status,
    memberCount: 1,
    createdBy: profile.uid,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'club_members', membershipId), {
    membershipId,
    clubId,
    clubName: name,
    institutionId: profile.institutionId,
    collegeAdminUid: profile.collegeAdminUid,
    uid: profile.uid,
    fullName: profile.fullName.trim().slice(0, 120),
    department: (profile.department || '').trim().slice(0, 80),
    position: 'Club Lead' as ClubPosition,
    permissions: [
      'manage_events',
      'scan_qr',
      'post_announcements',
      'manage_volunteers',
    ] as ClubPermission[],
    status: 'active',
    joinedAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return clubId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clubs/${clubId}`);
  }
}

export async function updateClubStatus(
  club: Club,
  nextStatus: ClubStatus,
  facultyAdvisorUid?: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'clubs', club.id), {
    status: nextStatus,
    facultyAdvisorUid: (facultyAdvisorUid ?? club.facultyAdvisorUid ?? '').trim(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clubs/${club.id}`);
  }
}

export async function requestJoinClub(club: Club, profile: UserProfile): Promise<void> {
  const membershipId = `${club.clubId}_${profile.uid}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'club_members', membershipId), {
    membershipId,
    clubId: club.clubId,
    clubName: club.name,
    institutionId: club.institutionId,
    collegeAdminUid: club.collegeAdminUid,
    uid: profile.uid,
    fullName: profile.fullName.trim().slice(0, 120),
    department: (profile.department || '').trim().slice(0, 80),
    position: 'Member' as ClubPosition,
    permissions: [],
    status: 'pending',
    joinedAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `club_members/${membershipId}`);
  }
}

export async function updateClubMemberRoleOrStatus(
  club: Club,
  member: ClubMember,
  updates: {
    status: 'pending' | 'active' | 'rejected';
    position: ClubPosition;
    permissions: ClubPermission[];
  }
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'club_members', member.id), {
    status: updates.status,
    position: updates.position,
    permissions: updates.permissions,
    updatedAt: now,
  });

  if (member.status !== 'active' && updates.status === 'active') {
    batch.update(doc(db, 'clubs', club.id), {
      memberCount: club.memberCount + 1,
      updatedAt: now,
    });
  } else if (member.status === 'active' && updates.status !== 'active' && club.memberCount > 1) {
    batch.update(doc(db, 'clubs', club.id), {
      memberCount: club.memberCount - 1,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `club_members/${member.id}`);
  }
}
