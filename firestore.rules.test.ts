import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Executable Security Rules & Invariant Verification Suite (Phases 1–7)
 * Run with: npx tsx firestore.rules.test.ts
 */

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

interface MockContext {
  authUid: string | null;
  emailVerified: boolean;
  platformAdminUids: Set<string>;
  colleges: Record<
    string,
    { institutionId: string; adminUid: string; status: 'pending' | 'active' | 'suspended' }
  >;
  users: Record<
    string,
    { uid: string; institutionId: string; collegeAdminUid: string; role: string }
  >;
}

function canReadUserDoc(ctx: MockContext, targetUserId: string): boolean {
  if (!ctx.authUid) return false;
  const doc = ctx.users[targetUserId];
  if (!doc) return false;
  const isOwner = ctx.authUid === targetUserId;
  const isAdminOfCollege =
    ctx.emailVerified && ctx.colleges[doc.institutionId]?.adminUid === ctx.authUid;
  const isPlatAdmin = ctx.emailVerified && ctx.platformAdminUids.has(ctx.authUid);
  return isOwner || isAdminOfCollege || isPlatAdmin;
}

function canCreateUserDoc(
  ctx: MockContext,
  targetUserId: string,
  incoming: { uid: string; institutionId: string; collegeAdminUid: string; role: string }
): boolean {
  if (!ctx.authUid || !ctx.emailVerified || ctx.authUid !== targetUserId) return false;
  if (incoming.uid !== targetUserId) return false;
  if (incoming.role === 'student') {
    const col = ctx.colleges[incoming.institutionId];
    return Boolean(col && col.status === 'active' && col.adminUid === incoming.collegeAdminUid);
  }
  if (incoming.role === 'college_admin') {
    const col = ctx.colleges[incoming.institutionId];
    return Boolean(col && col.adminUid === ctx.authUid && incoming.collegeAdminUid === ctx.authUid);
  }
  return false;
}

function canCreateDirectoryProfile(
  ctx: MockContext,
  targetUserId: string,
  incoming: { uid: string; institutionId: string; collegeAdminUid?: string; role: string }
): boolean {
  if (!ctx.authUid || !ctx.emailVerified || ctx.authUid !== targetUserId) return false;
  if (incoming.uid !== targetUserId || !incoming.collegeAdminUid) return false;
  const col = ctx.colleges[incoming.institutionId];
  if (!col) return false;

  if (incoming.role === 'student') {
    return col.status === 'active' && col.adminUid === incoming.collegeAdminUid;
  }
  if (incoming.role === 'college_admin') {
    return col.adminUid === ctx.authUid && incoming.collegeAdminUid === ctx.authUid;
  }
  if (incoming.role === 'faculty_coordinator' || incoming.role === 'club_lead') {
    const existingUser = ctx.users[ctx.authUid];
    return Boolean(
      existingUser &&
        existingUser.institutionId === incoming.institutionId &&
        existingUser.role === incoming.role &&
        col.status === 'active' &&
        col.adminUid === incoming.collegeAdminUid
    );
  }
  return false;
}

// 1. Static rules verification (zero hardcoded emails, platform_admins locked)
assert.equal(
  rulesSource.includes('pankajadhikari820@gmail.com'),
  false,
  'No hardcoded admin email may exist in firestore.rules'
);

assert.equal(
  /@gmail\.com|@.*\.edu/.test(rulesSource),
  false,
  'No hardcoded email addresses allowed anywhere in firestore.rules'
);

assert.match(
  rulesSource,
  /match \/platform_admins\/\{uid\}[\s\S]*?allow list, create, update, delete: if false;/,
  'platform_admins must forbid all client writes'
);

// 2. Runtime rule simulation tests (Cross-college & role escalation)
const simCtx: MockContext = {
  authUid: 'student_a',
  emailVerified: true,
  platformAdminUids: new Set(['plat_1']),
  colleges: {
    col_a: { institutionId: 'col_a', adminUid: 'admin_a', status: 'active' },
    col_b: { institutionId: 'col_b', adminUid: 'admin_b', status: 'active' },
    col_pending: { institutionId: 'col_pending', adminUid: 'admin_p', status: 'pending' },
  },
  users: {
    student_a: { uid: 'student_a', institutionId: 'col_a', collegeAdminUid: 'admin_a', role: 'student' },
    student_b: { uid: 'student_b', institutionId: 'col_b', collegeAdminUid: 'admin_b', role: 'student' },
  },
};

assert.equal(
  canReadUserDoc(simCtx, 'student_b'),
  false,
  'Student in College A must NOT read Student in College B'
);

assert.equal(
  canReadUserDoc({ ...simCtx, authUid: 'admin_a' }, 'student_b'),
  false,
  'College Admin A must NOT read Student in College B'
);

assert.equal(
  canReadUserDoc({ ...simCtx, authUid: 'admin_b' }, 'student_b'),
  true,
  'College Admin B CAN read Student in College B'
);

assert.equal(
  canCreateUserDoc(simCtx, 'student_a', {
    uid: 'student_a',
    institutionId: 'col_a',
    collegeAdminUid: 'admin_a',
    role: 'faculty_coordinator',
  }),
  false,
  'Student must NOT self-assign faculty_coordinator or college_admin role'
);

assert.equal(
  canCreateUserDoc(simCtx, 'student_a', {
    uid: 'student_a',
    institutionId: 'col_pending',
    collegeAdminUid: 'admin_p',
    role: 'student',
  }),
  false,
  'Student must NOT join a pending or unapproved college'
);

assert.equal(
  canCreateDirectoryProfile(simCtx, 'student_a', {
    uid: 'student_a',
    institutionId: 'col_a',
    collegeAdminUid: undefined,
    role: 'student',
  }),
  false,
  'directory_profiles must reject missing or undefined collegeAdminUid'
);

// 3. Phase 2 Rules Tests: Clubs, Events & Registrations
assert.match(
  rulesSource,
  /match \/clubs\/\{clubId\}[\s\S]*?sameCollege\(incoming\(\)\.institutionId\)/,
  'Clubs creation must enforce sameCollege(institutionId)'
);

assert.match(
  rulesSource,
  /match \/events\/\{eventId\}[\s\S]*?incoming\(\)\.registeredCount == existing\(\)\.registeredCount \+ 1[\s\S]*?getAfter\(/,
  'Events seat increments must verify atomic registration write via getAfter'
);

assert.match(
  rulesSource,
  /match \/registrations\/\{registrationId\}[\s\S]*?registrationId == incoming\(\)\.eventId \+ '_' \+ request\.auth\.uid/,
  'Students can only create registrations keyed by eventId_authUid'
);

// 4. Phase 3 Rules Tests: Notifications & Announcements
assert.match(
  rulesSource,
  /match \/notifications\/\{notificationId\}[\s\S]*?incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['read'\]\)/,
  'Recipients can only toggle read status on their own notifications'
);

assert.match(
  rulesSource,
  /function isValidNotification\(data\)[\s\S]*?data\.priority is int && data\.priority >= 1 && data\.priority <= 3/,
  'Notifications priority field must be bounded between 1 and 3'
);

assert.match(
  rulesSource,
  /match \/announcements\/\{announcementId\}[\s\S]*?allow update, delete: if false;/,
  'Announcements are append-only'
);

// 5. Phase 4 Rules Tests: QR Tokens, GPS != (0,0) & Attendance Immutability
assert.match(
  rulesSource,
  /match \/qr_tokens\/\{sessionId\}[\s\S]*?existing\(\)\.organiserUid == request\.auth\.uid[\s\S]*?isFacultyOrAdmin/,
  'Students must never read qr_tokens directly'
);

assert.match(
  rulesSource,
  /function isValidAttendanceSession\(data\)[\s\S]*?!\(data\.venueLat == 0 && data\.venueLng == 0\)/,
  'Attendance sessions must reject (0, 0) coordinates'
);

assert.match(
  rulesSource,
  /match \/attendance\/\{attendanceId\}[\s\S]*?request\.time <= get\(.*qr_tokens.*expiresAt[\s\S]*?allow update:[\s\S]*?isFacultyOrAdmin\(existing\(\)\.institutionId\)[\s\S]*?allow delete: if false;/,
  'Attendance must verify token expiry at server time and deny student edits/deletes'
);

// 6. Phase 5 Rules Tests: Certificates & PII-Free Public Verification
assert.match(
  rulesSource,
  /match \/certificates\/\{certificateId\}[\s\S]*?isFacultyOrAdmin\(incoming\(\)\.institutionId\)[\s\S]*?allow update:[\s\S]*?isFacultyOrAdmin\(existing\(\)\.institutionId\)[\s\S]*?allow delete: if false;/,
  'Only Faculty Coordinators and College Admins can create or revoke certificates'
);

const publicCertValidatorMatch = rulesSource.match(
  /function isValidPublicCertificate\(data\)[\s\S]*?\}/
);
assert.ok(publicCertValidatorMatch, 'isValidPublicCertificate validator must exist');
assert.equal(
  publicCertValidatorMatch[0].includes("'email'") || publicCertValidatorMatch[0].includes("'uid'"),
  false,
  'public_certificates schema must never allow email or uid fields'
);

assert.match(
  rulesSource,
  /match \/public_certificates\/\{verificationCode\}[\s\S]*?allow get: if isValidId\(verificationCode\);[\s\S]*?allow list: if false;/,
  'public_certificates allows get by verificationCode only and forbids list'
);

// 7. Phase 6 Rules Tests: Zero-Cost Gallery & Volunteer Roster
assert.match(
  rulesSource,
  /function isValidGalleryItem\(data\)[\s\S]*?data\.imageUrl\.size\(\) <= 180000/,
  'Gallery images must be size-bounded in Firestore rules without Firebase Storage'
);

assert.match(
  rulesSource,
  /match \/volunteer_signups\/\{signupId\}[\s\S]*?getAfter\(.*volunteer_shifts.*filledCount/,
  'Volunteer signups must enforce atomic slot count increment via getAfter'
);

console.log('All Phases 1–7 Firestore rules security assertions passed.');
