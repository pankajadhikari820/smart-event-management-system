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
  emailPrefs?: EmailPreferences;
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

export type ClubCategory = 'Technical' | 'Cultural' | 'Sports' | 'Literary' | 'Social' | 'Other';
export type ClubStatus = 'pending' | 'active' | 'suspended';
export type ClubPosition = 'Member' | 'Coordinator' | 'Secretary' | 'Treasurer' | 'Vice Lead' | 'Club Lead';
export type ClubPermission = 'manage_events' | 'scan_qr' | 'post_announcements' | 'manage_volunteers';

export interface Club {
  id: string;
  clubId: string;
  institutionId: string;
  collegeAdminUid: string;
  name: string;
  category: ClubCategory;
  description: string;
  leadUid: string;
  leadName: string;
  facultyAdvisorUid: string;
  status: ClubStatus;
  memberCount: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ClubMember {
  id: string;
  membershipId: string;
  clubId: string;
  clubName: string;
  institutionId: string;
  collegeAdminUid: string;
  uid: string;
  fullName: string;
  department: string;
  position: ClubPosition;
  permissions: ClubPermission[];
  status: 'pending' | 'active' | 'rejected';
  joinedAt: Timestamp;
  updatedAt: Timestamp;
}

export type EventStatus =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'ongoing'
  | 'completed'
  | 'cancelled';

export interface EventRecord {
  id: string;
  eventId: string;
  institutionId: string;
  collegeAdminUid: string;
  clubId: string;
  clubName: string;
  title: string;
  description: string;
  category: string;
  venue: string;
  startTimeMs: number;
  endTimeMs: number;
  capacity: number;
  registeredCount: number;
  waitlistCount: number;
  status: EventStatus;
  createdBy: string;
  createdByName: string;
  approvedByUid: string;
  rejectionReason: string;
  requireAttendanceForCert: boolean;
  minCertHours: number;
  volunteerSlots: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type RegistrationStatus = 'confirmed' | 'waitlisted' | 'cancelled';

export interface EventRegistration {
  id: string;
  registrationId: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  institutionId: string;
  collegeAdminUid: string;
  uid: string;
  studentName: string;
  rollNumber: string;
  department: string;
  status: RegistrationStatus;
  waitlistPosition: number;
  attendanceStatus: 'none' | 'present' | 'flagged';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Faculty Approval',
  published: 'Published',
  ongoing: 'Ongoing',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export interface EmailPreferences {
  clubs: boolean;
  events: boolean;
  registrations: boolean;
  reminders: boolean;
  certificates: boolean;
}

export const DEFAULT_EMAIL_PREFS: EmailPreferences = {
  clubs: true,
  events: true,
  registrations: true,
  reminders: true,
  certificates: true,
};

export type NotificationType =
  | 'club'
  | 'event'
  | 'registration'
  | 'waitlist'
  | 'reminder'
  | 'certificate';

export type EmailDeliveryStatus =
  | 'not_applicable'
  | 'sent'
  | 'failed'
  | 'not_configured'
  | 'skipped_pref';

export interface NotificationItem {
  id: string;
  notificationId: string;
  institutionId: string;
  collegeAdminUid: string;
  recipientUid: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  priority?: 1 | 2 | 3;
  emailStatus: EmailDeliveryStatus;
  emailError: string;
  createdAt: Timestamp;
}

export interface AnnouncementItem {
  id: string;
  announcementId: string;
  institutionId: string;
  collegeAdminUid: string;
  clubId: string;
  clubName: string;
  eventId: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  createdAt: Timestamp;
}

export interface AttendanceSession {
  id: string;
  sessionId: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  institutionId: string;
  collegeAdminUid: string;
  organiserUid: string;
  organiserName: string;
  venueName: string;
  venueLat: number;
  venueLng: number;
  radiusMeters: number;
  maxAccuracyMeters: number;
  status: 'active' | 'ended';
  startedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface QrTokenRecord {
  sessionId: string;
  eventId: string;
  institutionId: string;
  collegeAdminUid: string;
  organiserUid: string;
  currentToken: string;
  previousToken: string;
  rotationCount: number;
  rotatedAt: Timestamp;
  expiresAt: Timestamp;
}

export type AttendanceStatus = 'present' | 'flagged' | 'rejected';

export interface AttendanceRecord {
  id: string;
  attendanceId: string;
  sessionId: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  institutionId: string;
  collegeAdminUid: string;
  uid: string;
  studentName: string;
  rollNumber: string;
  submittedToken: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  distanceMeters: number;
  deviceHash: string;
  status: AttendanceStatus;
  flagReason: string;
  reviewedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type CertificateStatus = 'valid' | 'revoked';

export interface CertificateRecord {
  id: string;
  certificateId: string;
  verificationCode: string;
  institutionId: string;
  collegeAdminUid: string;
  collegeName: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  clubName: string;
  uid: string;
  studentName: string;
  rollNumber?: string;
  department?: string;
  roleLabel: string;
  hoursAwarded: number;
  status: CertificateStatus;
  issuedByUid: string;
  issuedByName: string;
  revokedReason?: string;
  issuedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PublicCertificateRecord {
  verificationCode: string;
  studentName: string;
  eventTitle: string;
  clubName: string;
  collegeName: string;
  roleLabel: string;
  hoursAwarded: number;
  status: CertificateStatus;
  issuedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GalleryItem {
  id: string;
  itemId: string;
  institutionId: string;
  collegeAdminUid: string;
  clubId: string;
  clubName: string;
  eventId: string;
  eventTitle: string;
  caption: string;
  imageUrl: string;
  authorUid: string;
  authorName: string;
  createdAt: Timestamp;
}

export interface VolunteerShift {
  id: string;
  shiftId: string;
  institutionId: string;
  collegeAdminUid: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  clubName: string;
  title: string;
  description: string;
  slots: number;
  filledCount: number;
  hoursAwarded: number;
  startTimeMs: number;
  endTimeMs: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VolunteerSignup {
  id: string;
  signupId: string;
  shiftId: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  institutionId: string;
  collegeAdminUid: string;
  uid: string;
  studentName: string;
  rollNumber?: string;
  status: 'assigned' | 'completed' | 'cancelled';
  hoursCredited: number;
  markedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}




