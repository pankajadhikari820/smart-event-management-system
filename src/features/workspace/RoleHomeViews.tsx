import React, { useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  College,
  COLLEGE_STATUS_LABELS,
  ROLE_LABELS,
  UserProfile,
} from '../../lib/types';
import { AppShell } from '../../components/AppShell';
import { useToast } from '../../components/ToastContext';

interface RoleHomeViewsProps {
  profile: UserProfile;
  college: College | null;
  onGoHome: () => void;
  onLogout: () => Promise<void>;
}

export function RoleHomeViews({
  profile,
  college,
  onGoHome,
  onLogout,
}: RoleHomeViewsProps) {
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(profile.fullName);
  const [department, setDepartment] = useState(profile.department || '');
  const [rollNumber, setRollNumber] = useState(profile.rollNumber || '');
  const [year, setYear] = useState(profile.year || '');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanDept = department.trim();
    const cleanRoll = rollNumber.trim();
    const cleanYear = year.trim();

    if (cleanName.length < 2 || cleanName.length > 120) {
      showToast('Full name must be between 2 and 120 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'users', profile.uid), {
        fullName: cleanName,
        department: cleanDept,
        rollNumber: cleanRoll,
        year: cleanYear,
        updatedAt: now,
      });

      const dirRef = doc(db, 'directory_profiles', profile.uid);
      const dirSnap = await getDoc(dirRef);
      if (dirSnap.exists()) {
        batch.update(dirRef, {
          fullName: cleanName,
          department: cleanDept,
          rollNumber: cleanRoll,
          year: cleanYear,
          updatedAt: now,
        });
      } else {
        batch.set(dirRef, {
          uid: profile.uid,
          fullName: cleanName,
          institutionId: profile.institutionId,
          collegeAdminUid: profile.collegeAdminUid,
          role: profile.role,
          department: cleanDept,
          rollNumber: cleanRoll,
          year: cleanYear,
          isActive: profile.isActive,
          createdAt: now,
          updatedAt: now,
        });
      }

      await batch.commit();
      showToast('Profile saved.', 'success');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'Unable to save profile.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      workspaceTitle={`${ROLE_LABELS[profile.role]} Home`}
      userName={profile.fullName}
      userEmail={profile.email}
      role={profile.role}
      collegeName={college?.name || profile.institutionName}
      navItems={[{ id: 'home', label: 'My Workspace' }]}
      activeNavId="home"
      onSelectNav={() => {}}
      onGoHome={onGoHome}
      onLogout={onLogout}
    >
      <div className="space-y-6">
        <div className="cems-card p-6 space-y-2">
          <h2 className="text-base font-semibold">
            {college?.name || profile.institutionName || 'Verified Campus Account'}
          </h2>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Role: <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">{ROLE_LABELS[profile.role]}</span> ·{' '}
            College Status: {college ? COLLEGE_STATUS_LABELS[college.status] : 'Active'} ·{' '}
            College Code: <span className="font-mono">{college?.joinCode || '-'}</span>
          </p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] pt-1">
            {profile.role === 'faculty_coordinator' &&
              'Phase 1 active: your Faculty Coordinator role is verified. Event approvals, flagged attendance review, and certificate issuance arrive in Phases 3–5.'}
            {profile.role === 'club_lead' &&
              'Phase 1 active: your Club Lead / Core Team role is verified. Club profiles, event creation, and QR attendance sessions arrive in Phases 2–4.'}
            {profile.role === 'student' &&
              'Phase 1 active: your Student membership is verified inside this college. Event discovery, registrations, QR check-in, and certificates arrive in Phases 2–5.'}
          </p>
        </div>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="cems-card p-6 space-y-4">
          <h3 className="text-sm font-semibold">My Campus Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <input
                type="text"
                maxLength={80}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Roll Number / ID</label>
              <input
                type="text"
                maxLength={40}
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                className="cems-input font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Year / Semester</label>
              <input
                type="text"
                maxLength={20}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="cems-input"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
