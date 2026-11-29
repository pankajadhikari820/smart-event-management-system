import type { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'platform_admin'
  | 'college_admin'
  | 'faculty_coordinator'
  | 'club_lead'
  | 'student';

export type CollegeRole = Exclude<UserRole, 'platform_admin'>;

export type CollegeType = 'University' | 'College' | 'Institute' | 'School';

export type CollegeStatus = 'pending' | 'active' | 'suspended';

export interface College {
  id: string;
  institutionId: string;
  name: string;
  type: CollegeType;
  officialEmail: string;
  contactNumber: string;
  address: string;
  website?: string;
  joinCode: string;
  adminUid: string;
  adminName: string;
  status: CollegeStatus;
  statusReason?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  institutionId: string;
  institutionName?: string;
  collegeAdminUid: string;
  role: CollegeRole;
  department?: string;
  rollNumber?: string;
  year?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DirectoryProfile {
  uid: string;
  fullName: string;
  institutionId: string;
  collegeAdminUid: string;
  role: CollegeRole;
  department?: string;
  rollNumber?: string;
  year?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Department {
  id: string;
  institutionId: string;
  collegeAdminUid: string;
  name: string;
  code: string;
  createdBy: string;
  createdAt: Timestamp;
}

export interface RosterInvite {
  id: string;
  institutionId: string;
  collegeAdminUid: string;
  email: string;
  fullName: string;
  rollNumber?: string;
  department?: string;
  year?: string;
  status: 'pending' | 'claimed';
  claimedByUid?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AuditLog {
  id: string;
  institutionId: string;
  collegeAdminUid: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt: Timestamp;
}

export interface ServerSessionInfo {
  uid: string;
  email: string;
  emailVerified: boolean;
  matchesConfiguredAdminEmail: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  platform_admin: 'Platform Admin',
  college_admin: 'College Admin',
  faculty_coordinator: 'Faculty Coordinator',
  club_lead: 'Club Lead / Core Team',
  student: 'Student',
};

export const COLLEGE_STATUS_LABELS: Record<CollegeStatus, string> = {
  pending: 'Pending Approval',
  active: 'Approved & Active',
  suspended: 'Suspended',
};
