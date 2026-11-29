# CEMS Phase 1 Security Specification (Zero-Cost Architecture)

## Trust Boundaries & Multi-College Isolation
1. **No Hardcoded Admin Email**: Platform Admin privileges are stored exclusively in `/platform_admins/{uid}` (server/Console-provisioned; client `create`, `update`, and `delete` are unconditionally denied).
2. **Tenant Scoping (`institutionId`)**: Every tenant document (`/users`, `/directory_profiles`, `/departments`, `/roster_invites`, `/audit_logs`) carries `institutionId` and `collegeAdminUid`.
   - A user in College A cannot read or list private `/users`, `/roster_invites`, `/departments`, or `/audit_logs` from College B.
   - Students can only read/list their own `/users/{uid}` document and claim their own email-matched `/roster_invites/{inviteId}`.
3. **College Onboarding & Approval**:
   - Creating `/colleges/{collegeId}` always forces `status == 'pending'` and `adminUid == request.auth.uid`.
   - Only a verified `platform_admin` can transition `colleges.status` (`pending -> active`, `active -> suspended`, `suspended -> active`).
   - Students can join a college (`users` + `directory_profiles`) **only** when `colleges/{institutionId}.status == 'active'` and their email is verified.
4. **Role Escalation Prevention**:
   - Users creating their own `/users/{uid}` can only claim `student` (against an active college) or `college_admin` (when they own the newly created `colleges/{institutionId}` doc in the same transaction or pre-existing doc).
   - Users updating their own `/users/{uid}` cannot change `role`, `institutionId`, `collegeAdminUid`, or `isActive`.
   - Only the owning `college_admin` (for `student`, `faculty_coordinator`, `club_lead`) or `platform_admin` can change roles.
5. **Locked Future-Phase Collections**:
   - `/attendance/{id}`, `/certificates/{id}`, `/qr_tokens/{id}`, `/clubs/{id}`, `/events/{id}`, `/registrations/{id}` are locked (`allow read, write: if false`) in Phase 1 so no client can forge attendance or certificates before their Phase rules are authored.
6. **Backend Token Verification**:
   - Express API routes (`/api/auth/session`) verify the Firebase ID Token (`RS256` signature against Google SecureToken X.509 certificates, `aud`, `iss`, `exp`, `iat`, non-empty `sub`) and never accept user identity or role from request bodies.
