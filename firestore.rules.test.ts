/**
 * Firestore Security Rules Verification Specification
 * Covers positive and negative authorization assertions across multi-institution isolation,
 * dynamic club permissions, last-president protection, FIFO waitlist, and dual QR attendance.
 */
export const SECURITY_RULE_ASSERTIONS = [
  {
    name: 'blocks cross-institution user and operational reads',
    expect: 'DENY when Institution A user queries or gets Institution B registrations, attendance, or users',
  },
  {
    name: 'blocks self-escalation to Institution Head for unowned institution',
    expect: 'DENY creating users/{uid} with role="Institution Head" when institution.ownerUid != request.auth.uid',
  },
  {
    name: 'blocks student from mutating club_members permissions or role',
    expect: 'DENY updating club_members/{id} permissions map without assign_roles permission or President ownership',
  },
  {
    name: 'protects last active club president from removal or demotion',
    expect: 'DENY updating or deleting club_members/{clubId}_{presidentUid} while clubs/{clubId}.presidentUid == userId',
  },
  {
    name: 'requires institution head approval before club becomes approved',
    expect: 'DENY non-head applicant creating clubs/{clubId} directly with status="approved"',
  },
  {
    name: 'enforces dynamic club permission per feature domain',
    expect: 'DENY treasurer with view_finance from marking attendance without attendance permissions',
  },
  {
    name: 'requires invited user acceptance before membership becomes active',
    expect: 'ALLOW target user transitioning own membershipStatus invited -> active without changing permissions',
  },
  {
    name: 'enforces atomic capacity and FIFO waitlist creation',
    expect: 'DENY registering confirmed seat when registeredCount >= maxParticipants',
  },
  {
    name: 'allows public single-doc certificate lookup by certificateCode without list',
    expect: 'ALLOW get /certificates/{code}; DENY unauthenticated list /certificates',
  },
];
