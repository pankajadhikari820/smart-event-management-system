import React, { useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  College,
  COLLEGE_STATUS_LABELS,
  ROLE_LABELS,
  UserProfile,
} from '../../lib/types';
import { AppShell, NavSectionItem } from '../../components/AppShell';
import { useToast } from '../../components/ToastContext';
import { useCollegeWorkspaceData } from './useCollegeWorkspaceData';
import { FeatureTabId, WorkspaceFeatureRouter } from './WorkspaceFeatureRouter';

interface RoleHomeViewsProps {
  profile: UserProfile;
  college: College | null;
  onGoHome: () => void;
  onOpenPublicVerify: (code: string) => void;
  onLogout: () => Promise<void>;
}

type RoleNavId = 'home' | FeatureTabId;

export function RoleHomeViews({
  profile,
  college,
  onGoHome,
  onOpenPublicVerify,
  onLogout,
}: RoleHomeViewsProps) {
  const { showToast } = useToast();
  const workspace = useCollegeWorkspaceData(profile);
  const [activeNav, setActiveNav] = useState<RoleNavId>('home');
  const [fullName, setFullName] = useState(profile.fullName);
  const [department, setDepartment] = useState(profile.department || '');
  const [rollNumber, setRollNumber] = useState(profile.rollNumber || '');
  const [year, setYear] = useState(profile.year || '');
  const [saving, setSaving] = useState(false);

  const collegeName = college?.name || profile.institutionName || 'Verified Campus';
  const unreadCount = workspace.notifications.filter((n) => !n.read).length;

  const navItems: NavSectionItem[] = [
    { id: 'home', label: 'My Overview & Profile' },
    { id: 'clubs', label: 'Clubs & Memberships' },
    { id: 'events', label: 'Events & Calendar' },
    { id: 'attendance', label: 'QR Attendance' },
    { id: 'certificates', label: 'Certificates & Transcript' },
    { id: 'volunteers', label: 'Volunteer Roster' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'gallery', label: 'Campus Gallery' },
    {
      id: 'notifications',
      label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
    },
    ...(profile.role === 'faculty_coordinator' || profile.role === 'club_lead'
      ? [{ id: 'reports', label: 'Reports & Analytics' }]
      : []),
    { id: 'dsa_lab', label: 'DSA Lab' },
  ];

  const handleSelectNav = (id: string) => {
    const next = id as RoleNavId;
    setActiveNav(next);
    const label = navItems.find((n) => n.id === id)?.label || id;
    workspace.recordRecent(`nav_${id}`, label, 'Section');
  };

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
        let resolvedCollegeAdminUid = profile.collegeAdminUid || college?.adminUid;
        if (!resolvedCollegeAdminUid && profile.institutionId) {
          const colSnap = await getDoc(doc(db, 'colleges', profile.institutionId));
          if (colSnap.exists()) {
            resolvedCollegeAdminUid = (colSnap.data() as College).adminUid;
          }
        }
        if (!resolvedCollegeAdminUid || !profile.institutionId) {
          throw new Error('Missing college record for this profile.');
        }
        batch.set(dirRef, {
          uid: profile.uid,
          fullName: cleanName,
          institutionId: profile.institutionId,
          collegeAdminUid: resolvedCollegeAdminUid,
          role: profile.role,
          department: cleanDept,
          rollNumber: cleanRoll,
          year: cleanYear,
          isActive: typeof profile.isActive === 'boolean' ? profile.isActive : true,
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
      workspaceTitle={`${ROLE_LABELS[profile.role]} Workspace`}
      userName={profile.fullName}
      userEmail={profile.email}
      role={profile.role}
      collegeName={collegeName}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={handleSelectNav}
      onGoHome={onGoHome}
      onLogout={onLogout}
    >
      {activeNav === 'home' ? (
        <div className="space-y-6">
          <div className="cems-card p-6 space-y-3">
            <h2 className="text-base font-semibold">{collegeName}</h2>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Role:{' '}
              <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">
                {ROLE_LABELS[profile.role]}
              </span>{' '}
              · Status: {college ? COLLEGE_STATUS_LABELS[college.status] : 'Active'} · College Code:{' '}
              <span className="font-mono">{college?.joinCode || '-'}</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {workspace.clubs.filter((c) => c.status === 'active').length}
                </p>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Active Clubs</p>
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {workspace.events.filter((e) => e.status === 'published' || e.status === 'ongoing').length}
                </p>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Live Events</p>
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {workspace.myRegistrations.filter((r) => r.status === 'confirmed').length}
                </p>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">My Confirmed Seats</p>
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {workspace.certificates.filter((c) => c.uid === profile.uid && c.status === 'valid').length}
                </p>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">My Certificates</p>
              </div>
            </div>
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
      ) : (
        <WorkspaceFeatureRouter
          tab={activeNav}
          profile={profile}
          collegeName={collegeName}
          workspace={workspace}
          onOpenPublicVerify={onOpenPublicVerify}
        />
      )}
    </AppShell>
  );
}
