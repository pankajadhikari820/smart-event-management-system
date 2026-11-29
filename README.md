# CEMS — Campus Event and Club Management System

Multi-college Campus Event & Club Management System built with React, TypeScript, Tailwind CSS, Express, Firebase Auth, and Cloud Firestore on a **100% Zero-Cost Starter Tier** architecture (no Admin SDK, no Cloud Functions, no Cloud Storage, no paid APIs).

---

## Key Capabilities (Phases 1–7)

1. **Multi-College Onboarding & Strict Tenant Isolation (Phase 1)**
   - Colleges onboard with `pending` -> `active` / `suspended` lifecycle governed by Platform Admins.
   - Students join active colleges with a College Code and verified email, automatically claiming CSV-imported roster invites.
   - Every document carries `institutionId`, enforced across `firestore.rules`.
2. **Clubs, Event Approvals, Registrations & Waitlist (Phase 2)**
   - Club applications, Faculty/Admin approval, position/permission assignment (`manage_events`, `scan_qr`, `post_announcements`, `manage_volunteers`).
   - Event lifecycle (`draft` -> `pending_approval` -> `published` -> `ongoing` -> `completed` / `cancelled`).
   - Venue & student timetable clash warnings via `IntervalTree`.
   - Transactional seat capacity and automatic `MinHeap` waitlist promotion on cancellation.
3. **In-App Notifications, Free Gmail SMTP & WhatsApp Share (Phase 3)**
   - User email preference toggles (`clubs`, `events`, `registrations`, `reminders`, `certificates`).
   - Optional free Gmail SMTP transport (`nodemailer`) via authenticated `POST /api/notifications/send-email`.
   - WhatsApp `wa.me` share links for events and announcements; SMS adapter explicitly marked disabled.
4. **Rotating QR Attendance with GPS & Device Checks (Phase 4)**
   - Organisers capture real GPS coordinates (rejecting `(0, 0)` at both client and Firestore rules).
   - `RingBuffer(2)` maintains `[currentToken, previousToken]` with 10-second rotation in `/qr_tokens/{sessionId}` (students **denied** read access).
   - Rules verify confirmed registration, active session, Haversine distance radius, token match, and server timestamp expiry (`request.time <= expiresAt`).
   - Faculty review and approve/reject flagged check-ins (students cannot edit or delete attendance).
5. **Certificates, Rule Builder, Public Verification & Transcript (Phase 5)**
   - Faculty rule builder (`requireAttendanceForCert`, `minCertHours`) and `HashTable` eligibility evaluation.
   - Atomic issuance writing `/certificates/{eventId}_{uid}` and strictly PII-free `/public_certificates/{verificationCode}`.
   - Public verification route (`/?verify=CODE`) accessible without login (exposes only student name, event, club, college, issue date, status).
   - Downloadable QR-stamped PDF Certificates and Co-Curricular Transcript PDF (`jsPDF`).
6. **Leaderboard, Zero-Cost Gallery, Volunteer Roster & Reports (Phase 6)**
   - Student Top-10 Leaderboard (`extractTopK` Min-Heap) and Club Ranking (`mergeSort`).
   - Zero-Storage Campus Gallery using browser HTML5 Canvas JPEG compression (`<= 175KB` data URL) or HTTPS URLs.
   - Transactional Volunteer Shifts & credited hours.
   - Live `Chart.js` visualizations and CSV export.
7. **Interactive DSA Lab & Verification Tests (Phase 7)**
   - Built-in DSA Lab inspecting all 8 data structures against live college data.

---

## Data Structures (PBL Mapping)

| Data Structure | File | Real CEMS Feature | Time Complexity |
| :--- | :--- | :--- | :--- |
| `HashTable` | `src/dsa/hashTable.ts` | Attendance/certificate/leaderboard joins | O(1) avg lookup |
| `Trie` | `src/dsa/trie.ts` | Prefix search for clubs & events | O(L) lookup |
| `MinHeap` | `src/dsa/minHeap.ts` | FIFO/priority event waitlist promotion | O(log N) push/pop |
| `IntervalTree` | `src/dsa/intervalSchedule.ts` | Venue & student timetable clash checks | O(log N + K) overlap |
| `mergeSort` | `src/dsa/mergeSort.ts` | Club ranking & report table sorting | O(N log N) |
| `extractTopK` | `src/dsa/leaderboardHeap.ts` | Student Top-K campus leaderboard | O(N log K) |
| `RingBuffer` | `src/dsa/ringBuffer.ts` | 2-token rotating QR grace window | O(1) push |
| `LRUCache` | `src/dsa/lruCache.ts` | Recently viewed workspace items | O(1) get/set |
| `DisjointSet` & `BipartiteClubGraph` | `src/dsa/graphAnalytics.ts` | Peer clusters & BFS club suggestions | O(α(N)) / O(V + E) |

---

## Verification Commands

```bash
npm run lint                  # TypeScript type-check (tsc --noEmit)
npm run build                 # Production Vite client bundle
npx eslint firestore.rules    # Security-rules linter
npx tsx src/dsa/dsa.test.ts   # Custom DSA unit tests
npx tsx firestore.rules.test.ts # Firestore security invariant tests
```

---

## Configuration Required in Your Environment

1. **Firebase Console**:
   - Enable **Email/Password** and **Google** providers under *Authentication -> Sign-in method*.
   - To designate a Platform Admin, verify the user's UID in Firebase Auth and create `/platform_admins/{uid}` directly in Firestore Console with `{ uid, email, grantedBy: "console", createdAt }`.
2. **Environment Variables (`.env`)**:
   - `PLATFORM_ADMIN_EMAIL`: optional server check for `/api/session/me`.
   - `GMAIL_USER` and `GMAIL_APP_PASSWORD` (Google App Password, not normal password): enables real Gmail SMTP email delivery on port 465. Without them, email delivery stays honestly marked `not_configured`.
3. **Firestore Composite Indexes** (create if Firebase Console logs an index link on first query):
   - `users`: `(institutionId ASC, collegeAdminUid ASC)`
   - `departments`: `(institutionId ASC, collegeAdminUid ASC)`
   - `roster_invites`: `(institutionId ASC, collegeAdminUid ASC)`
   - `registrations`: `(eventId ASC, status ASC)`
