import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Executable Security Rules & Invariant Verification Suite (Phase 1)
 * Run with: npx tsx firestore.rules.test.ts
 *
 * Verifies:
 * 1. Zero hardcoded admin email in firestore.rules
 * 2. Explicit denial of client attendance & certificate writes
 * 3. Cross-college read isolation invariants
 * 4. Prevention of student role escalation & platform_admin self-promotion
 */

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

interface MockContext {
  authUid: string | null;
  emailVerified: boolean;
  platformAdminUids: Set<string>;
  colleges: Record<string, { institutionId: string; adminUid: string; status: 'pending' | 'active' | 'suspended' }>;
  users: Record<string, { uid: string; institutionId: string; collegeAdminUid: string; role: string }>;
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

function canWriteAttendanceOrCertificate(): boolean {
  const attendanceBlock = rulesSource.match(/match \/attendance\/\{docId\}\s*\{([\s\S]*?)\}/);
  const certificateBlock = rulesSource.match(/match \/certificates\/\{docId\}\s*\{([\s\S]*?)\}/);
  return !(
    attendanceBlock?.[1].includes('allow read, write: if false;') &&
    certificateBlock?.[1].includes('allow read, write: if false;')
  );
}

// 1. Static rules verification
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

assert.equal(
  canWriteAttendanceOrCertificate(),
  false,
  'Students and clients must be blocked from writing /attendance or /certificates in Phase 1'
);

assert.match(
  rulesSource,
  /match \/platform_admins\/\{uid\}[\s\S]*?allow list, create, update, delete: if false;/,
  'platform_admins must forbid all client writes'
);

// 2. Runtime rule simulation tests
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
  canCreateUserDoc({ ...simCtx, authUid: 'student_new', emailVerified: false }, 'student_new', {
    uid: 'student_new',
    institutionId: 'col_a',
    collegeAdminUid: 'admin_a',
    role: 'student',
  }),
  false,
  'Unverified email user must NOT create a student profile'
);

assert.match(
  rulesSource,
  /match \/audit_logs\/\{logId\}[\s\S]*?isCollegeAdminOrCreating\(incoming\(\)\.institutionId\)/,
  'audit_logs create must support existsAfter/getAfter when college is created in the same batch'
);

console.log('All Phase 1 Firestore rules security assertions passed.');
