# CEMS Security Specification

## Multi-Tenant Isolation & Trust Boundaries
- **Institution Boundary**: Every tenant document (`users`, `public_profiles`, `club_applications`, `clubs`, `club_members`, `events`, `practice_sessions`, `registrations`, `event_waitlist`, `attendance`, `certificates`, `announcements`, `club_finance`, `notifications`, `feedback`, `audit_logs`) is bound to `institutionId` and `institutionOwnerUid`.
- **Cross-Institution Prevention**: Firestore Security Rules verify `sameInstitution(institutionId)` on all sensitive reads (`get`) and writes (`create`, `update`) and scope `allow list` queries strictly via `userId`, `applicantUid`, `authorizedUids`, `institutionOwnerUid`, or `isEmailAdmin()`.
- **Role & Permission Integrity**:
  - `Institution Head` role can only be claimed at registration if the user owns the referenced `institutions/{institutionId}` document (`ownerUid == request.auth.uid`).
  - Students cannot self-escalate `users.role` or modify `club_members.permissions`.
  - Club-level operations check active membership (`membershipStatus == 'active'`) and dynamic granular permission keys (`permissions[permKey] == true` or `position == 'President'`).
  - **Last-President Protection**: Rules reject any update or deletion on `club_members` that removes or demotes the club's designated `presidentUid` before ownership is transferred on `clubs/{clubId}`.

## Club Application & Invitation Controls
- `club_applications` require `status == 'pending'` on initial submission; only the `Institution Head` (owner of `institutionId`) or Platform Admin can transition status to `approved`, `rejected`, or `changes_requested`.
- `club_members` invitations require the target user to explicitly accept (`invited -> active`) or decline (`invited -> declined`) without modifying `position` or `permissions`.

## Registration, FIFO Waitlist & Dual QR Attendance
- Confirmed event seats are atomically booked via Firestore transactions (`registeredCount <= maxParticipants`) with duplicate prevention keyed on `${eventId}_${userId}`.
- Full events enqueue into `event_waitlist` ordered by `queueOrder` (FIFO).
- **Method A (10-Second Rotating QR)**: `/api/qr/generate` creates HMAC-SHA256 tokens expiring in 10 seconds with unique `jti` nonces; `/api/qr/verify` checks signature, expiry, replay per `(jti, studentUid)` and `(sessionId, studentUid)`, and optional GPS distance.
- **Method B (Student Personal QR Pass)**: `/api/student-pass/issue` issues a short-lived signed opaque token containing no email, password, or raw user ID; `/api/student-pass/verify` validates signature and expiry server-side before returning verified identity to authorized club scanners.
