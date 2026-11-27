export type InstitutionType = 'University' | 'College' | 'School' | 'Other Organization';

export type UserRole =
  | 'Platform Admin'
  | 'Institution Head'
  | 'Faculty Coordinator'
  | 'Club Officer'
  | 'Student';

export type ClubApplicationStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested';
export type ClubStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type ClubMembershipStatus = 'invited' | 'active' | 'declined' | 'removed';

export type EventStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'registration_open'
  | 'registration_closed'
  | 'ongoing'
  | 'completed'
  | 'cancelled';

export type SessionType = 'practice' | 'event_day';
export type SessionStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';
export type AttendanceStatus = 'present' | 'absent' | 'flagged' | 'pending_review';
export type AttendanceMethod = 'rotating_qr' | 'student_qr_scan' | 'manual';
export type CertificateStatus = 'valid' | 'revoked';

export const DEFAULT_CLUB_POSITIONS = [
  'President',
  'Vice President',
  'Secretary',
  'Joint Secretary',
  'Treasurer',
  'Faculty Coordinator',
  'Event Manager',
  'Technical Head',
  'Media Head',
  'Member',
] as const;

export const CLUB_CATEGORIES = [
  'Technical',
  'Cultural',
  'Sports',
  'Literary',
  'Photography',
  'Entrepreneurship',
  'Social Service',
  'Music and Dance',
  'Other',
] as const;

export type ClubPermissionKey =
  | 'view_members'
  | 'add_members'
  | 'remove_members'
  | 'assign_roles'
  | 'edit_member_details'
  | 'view_events'
  | 'create_events'
  | 'edit_events'
  | 'delete_draft_events'
  | 'publish_events'
  | 'cancel_events'
  | 'generate_qr'
  | 'start_attendance_session'
  | 'scan_student_qr'
  | 'mark_manual_attendance'
  | 'view_attendance_records'
  | 'edit_attendance_audit'
  | 'view_certificates'
  | 'generate_certificates'
  | 'reissue_certificates'
  | 'revoke_certificates'
  | 'view_finance'
  | 'add_income'
  | 'add_expenses'
  | 'export_finance_reports'
  | 'create_announcements'
  | 'edit_announcements'
  | 'delete_announcements'
  | 'view_reports'
  | 'export_reports';

export type ClubPermissions = Record<ClubPermissionKey, boolean>;

export const PERMISSION_GROUPS: {
  group: string;
  items: { key: ClubPermissionKey; label: string }[];
}[] = [
  {
    group: 'Member Management',
    items: [
      { key: 'view_members', label: 'View Members' },
      { key: 'add_members', label: 'Add Members' },
      { key: 'remove_members', label: 'Remove Members' },
      { key: 'assign_roles', label: 'Assign Roles' },
      { key: 'edit_member_details', label: 'Edit Member Details' },
    ],
  },
  {
    group: 'Event Management',
    items: [
      { key: 'view_events', label: 'View Events' },
      { key: 'create_events', label: 'Create Events' },
      { key: 'edit_events', label: 'Edit Events' },
      { key: 'delete_draft_events', label: 'Delete Draft Events' },
      { key: 'publish_events', label: 'Publish Events' },
      { key: 'cancel_events', label: 'Cancel Events' },
    ],
  },
  {
    group: 'Attendance & QR',
    items: [
      { key: 'generate_qr', label: 'Generate QR' },
      { key: 'start_attendance_session', label: 'Start Attendance Session' },
      { key: 'scan_student_qr', label: 'Scan Student QR' },
      { key: 'mark_manual_attendance', label: 'Mark Manual Attendance' },
      { key: 'view_attendance_records', label: 'View Attendance Records' },
      { key: 'edit_attendance_audit', label: 'Edit Attendance with Audit Log' },
    ],
  },
  {
    group: 'Certificates',
    items: [
      { key: 'view_certificates', label: 'View Certificates' },
      { key: 'generate_certificates', label: 'Generate Certificates' },
      { key: 'reissue_certificates', label: 'Reissue Certificates' },
      { key: 'revoke_certificates', label: 'Revoke Certificates' },
    ],
  },
  {
    group: 'Finance Ledger',
    items: [
      { key: 'view_finance', label: 'View Finance' },
      { key: 'add_income', label: 'Add Income' },
      { key: 'add_expenses', label: 'Add Expenses' },
      { key: 'export_finance_reports', label: 'Export Finance Reports' },
    ],
  },
  {
    group: 'Announcements',
    items: [
      { key: 'create_announcements', label: 'Create Announcements' },
      { key: 'edit_announcements', label: 'Edit Announcements' },
      { key: 'delete_announcements', label: 'Delete Announcements' },
    ],
  },
  {
    group: 'Reports & Exports',
    items: [
      { key: 'view_reports', label: 'View Reports' },
      { key: 'export_reports', label: 'Export Reports' },
    ],
  },
];

export function createEmptyPermissions(): ClubPermissions {
  return {
    view_members: false,
    add_members: false,
    remove_members: false,
    assign_roles: false,
    edit_member_details: false,
    view_events: true,
    create_events: false,
    edit_events: false,
    delete_draft_events: false,
    publish_events: false,
    cancel_events: false,
    generate_qr: false,
    start_attendance_session: false,
    scan_student_qr: false,
    mark_manual_attendance: false,
    view_attendance_records: false,
    edit_attendance_audit: false,
    view_certificates: false,
    generate_certificates: false,
    reissue_certificates: false,
    revoke_certificates: false,
    view_finance: false,
    add_income: false,
    add_expenses: false,
    export_finance_reports: false,
    create_announcements: false,
    edit_announcements: false,
    delete_announcements: false,
    view_reports: false,
    export_reports: false,
  };
}

export function createFullPermissions(): ClubPermissions {
  const perms = createEmptyPermissions();
  (Object.keys(perms) as ClubPermissionKey[]).forEach((k) => {
    perms[k] = true;
  });
  return perms;
}

export function defaultPermissionsForPosition(position: string): ClubPermissions {
  const p = position.trim().toLowerCase();
  if (p === 'president') {
    return createFullPermissions();
  }
  const base = createEmptyPermissions();
  if (p === 'vice president' || p === 'secretary') {
    base.view_members = true;
    base.add_members = true;
    base.edit_member_details = true;
    base.create_events = true;
    base.edit_events = true;
    base.publish_events = true;
    base.generate_qr = true;
    base.start_attendance_session = true;
    base.scan_student_qr = true;
    base.mark_manual_attendance = true;
    base.view_attendance_records = true;
    base.view_certificates = true;
    base.generate_certificates = true;
    base.create_announcements = true;
    base.edit_announcements = true;
    base.view_reports = true;
    base.export_reports = true;
    return base;
  }
  if (p === 'treasurer') {
    base.view_members = true;
    base.view_finance = true;
    base.add_income = true;
    base.add_expenses = true;
    base.export_finance_reports = true;
    base.view_reports = true;
    base.export_reports = true;
    return base;
  }
  if (p === 'event manager' || p === 'technical head') {
    base.view_members = true;
    base.create_events = true;
    base.edit_events = true;
    base.publish_events = true;
    base.generate_qr = true;
    base.start_attendance_session = true;
    base.scan_student_qr = true;
    base.mark_manual_attendance = true;
    base.view_attendance_records = true;
    base.view_certificates = true;
    base.generate_certificates = true;
    base.create_announcements = true;
    base.view_reports = true;
    return base;
  }
  if (p === 'media head' || p === 'joint secretary') {
    base.view_members = true;
    base.create_announcements = true;
    base.edit_announcements = true;
    base.view_reports = true;
    return base;
  }
  if (p === 'faculty coordinator') {
    base.view_members = true;
    base.view_events = true;
    base.publish_events = true;
    base.view_attendance_records = true;
    base.edit_attendance_audit = true;
    base.view_certificates = true;
    base.generate_certificates = true;
    base.revoke_certificates = true;
    base.view_finance = true;
    base.view_reports = true;
    base.export_reports = true;
    return base;
  }
  base.view_members = true;
  return base;
}

export const FIELD_LIMITS = {
  ID_MAX: 128,
  NAME_MIN: 2,
  NAME_MAX: 120,
  INST_NAME_MAX: 140,
  TITLE_MIN: 3,
  TITLE_MAX: 140,
  DESCRIPTION_MIN: 5,
  DESCRIPTION_MAX: 3000,
  CLUB_DESC_MAX: 1500,
  EMAIL_MAX: 160,
  ROLL_MAX: 40,
  DEPT_MAX: 80,
  VENUE_MAX: 160,
  REASON_MAX: 500,
  FEEDBACK_MAX: 1500,
  FINANCE_DESC_MAX: 400,
  AUTHORIZED_UIDS_MAX: 15,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export interface InstitutionPolicies {
  requireClubApproval: boolean;
  requireEventApproval: boolean;
  practiceMinPercent: number;
  requireEventDayPresent: boolean;
  certificateTagline: string;
}

export interface Institution {
  id: string;
  name: string;
  type: InstitutionType;
  officialEmail: string;
  contactNumber: string;
  address: string;
  website?: string;
  logoUrl?: string;
  academicYear?: string;
  joinCode: string;
  ownerUid: string;
  ownerName: string;
  status: 'active' | 'suspended';
  policies: InstitutionPolicies;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationPrefs {
  eventAnnouncements: boolean;
  attendanceAlerts: boolean;
  certificateAlerts: boolean;
  clubInvitations: boolean;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email?: string;
  institutionId: string;
  institutionName?: string;
  institutionOwnerUid: string;
  studentId?: string;
  department?: string;
  course?: string;
  year?: string;
  role: UserRole;
  profileImage?: string;
  notificationPrefs?: NotificationPrefs;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubApplication {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  applicantUid: string;
  clubName: string;
  category: string;
  description: string;
  logoUrl?: string;
  proposedPresidentName: string;
  presidentEmail: string;
  facultyCoordinatorName?: string;
  facultyCoordinatorUid?: string;
  contactInfo?: string;
  reason: string;
  status: ClubApplicationStatus;
  reviewedBy?: string;
  reviewReason?: string;
  clubId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Club {
  id: string;
  institutionId: string;
  institutionName?: string;
  institutionOwnerUid: string;
  name: string;
  description: string;
  category: string;
  logoUrl?: string;
  facultyCoordinatorUid?: string;
  facultyCoordinatorName?: string;
  presidentUid: string;
  presidentName: string;
  contactEmail?: string;
  customPositions?: string[];
  status: ClubStatus;
  rejectionReason?: string;
  memberCount: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubMember {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  clubId: string;
  clubName?: string;
  userId: string;
  userName: string;
  userDepartment?: string;
  userStudentId?: string;
  position: string;
  permissions: ClubPermissions;
  membershipStatus: ClubMembershipStatus;
  inviteToken?: string;
  assignedResponsibilities?: string;
  authorizedUids: string[];
  createdBy: string;
  joinedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CampusEvent {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  title: string;
  description: string;
  bannerUrl?: string;
  category: string;
  clubId: string;
  clubName: string;
  venue: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  registrationDeadline: string;
  maxParticipants: number;
  registeredCount: number;
  waitlistCount?: number;
  eventType: string;
  facultyCoordinatorUid?: string;
  facultyCoordinatorName?: string;
  contactInfo?: string;
  instructions?: string;
  status: EventStatus;
  rejectionReason?: string;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PracticeSession {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  eventId: string;
  clubId: string;
  title: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  location: string;
  gpsLat: number;
  gpsLng: number;
  allowedRadiusMeters: number;
  requireGps?: boolean;
  sessionType: SessionType;
  status: SessionStatus;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventRegistration {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  userId: string;
  studentName: string;
  studentId?: string;
  studentDepartment?: string;
  seatNumber: number;
  status: 'confirmed' | 'waitlisted' | 'cancelled';
  passCode: string;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventWaitlistEntry {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  userId: string;
  studentName: string;
  studentId?: string;
  studentDepartment?: string;
  queueOrder: number;
  status: 'waiting' | 'promoted' | 'cancelled';
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  eventId: string;
  sessionId: string;
  sessionTitle: string;
  sessionType: SessionType;
  clubId: string;
  userId: string;
  studentName: string;
  studentId?: string;
  status: AttendanceStatus;
  flagReason?: string;
  verificationMethod: AttendanceMethod;
  distanceMeters?: number;
  qrTokenHash?: string;
  markedBy?: string;
  markedByName?: string;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CertificateRecord {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionLogoUrl?: string;
  institutionOwnerUid: string;
  certificateCode: string;
  eventId: string;
  eventTitle: string;
  clubId: string;
  clubName: string;
  userId: string;
  studentName: string;
  achievementText: string;
  issueDate: string;
  reissuedCount?: number;
  status: CertificateStatus;
  revokedReason?: string;
  attendancePercentage: number;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnnouncementItem {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  clubId: string;
  clubName: string;
  eventId?: string;
  eventTitle?: string;
  title: string;
  body: string;
  priority: 'normal' | 'urgent' | 'schedule_update';
  isPublished: boolean;
  authorizedUids: string[];
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClubFinanceEntry {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  clubId: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  description: string;
  transactionDate: string;
  paymentMethod: string;
  receiptNote?: string;
  isCorrection: boolean;
  correctsTransactionId?: string;
  authorizedUids: string[];
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  userId: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  relatedPath?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventFeedback {
  id: string;
  institutionId: string;
  institutionOwnerUid: string;
  eventId: string;
  clubId: string;
  userId: string;
  studentName: string;
  overallRating: number;
  organizationRating: number;
  qualityRating: number;
  writtenFeedback: string;
  authorizedUids: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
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
  createdBy: string;
  createdAt?: unknown;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'pankajadhikari820@gmail.com';
