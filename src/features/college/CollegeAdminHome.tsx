import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Copy } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  College,
  COLLEGE_STATUS_LABELS,
  CollegeRole,
  Department,
  ROLE_LABELS,
  RosterInvite,
  UserProfile,
} from '../../lib/types';
import { AppShell, NavSectionItem } from '../../components/AppShell';
import { useToast } from '../../components/ToastContext';
import { CsvRosterPanel } from './CsvRosterPanel';
import { DepartmentsPanel } from './DepartmentsPanel';
import { useCollegeWorkspaceData } from '../workspace/useCollegeWorkspaceData';
import { FeatureTabId, WorkspaceFeatureRouter } from '../workspace/WorkspaceFeatureRouter';

interface CollegeAdminHomeProps {
  profile: UserProfile;
  college: College | null;
  onGoHome: () => void;
  onOpenPublicVerify: (code: string) => void;
  onLogout: () => Promise<void>;
}

type AdminNavId = 'overview' | 'members' | 'departments' | 'csv' | FeatureTabId;

export function CollegeAdminHome({
  profile,
  college,
  onGoHome,
  onOpenPublicVerify,
  onLogout,
}: CollegeAdminHomeProps) {
  const { showToast } = useToast();
  const workspace = useCollegeWorkspaceData(profile);
  const [activeNav, setActiveNav] = useState<AdminNavId>('overview');
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [invites, setInvites] = useState<RosterInvite[]>([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const collegeName = college?.name || profile.institutionName || 'Verified Campus';
  const unreadCount = workspace.notifications.filter((n) => !n.read).length;

  const navItems: NavSectionItem[] = [
    { id: 'overview', label: 'College Overview' },
    { id: 'clubs', label: 'Clubs & Approvals' },
    { id: 'events', label: 'Events & Approvals' },
    { id: 'attendance', label: 'QR Attendance' },
    { id: 'certificates', label: 'Certificates & Rules' },
    { id: 'volunteers', label: 'Volunteer Roster' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'gallery', label: 'Campus Gallery' },
    { id: 'reports', label: 'Reports & CSV' },
    {
      id: 'notifications',
      label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications',
    },
    { id: 'members', label: 'Members & Roles' },
    { id: 'departments', label: 'Departments' },
    { id: 'csv', label: 'CSV Roster Import' },
    { id: 'dsa_lab', label: 'DSA Lab' },
  ];

  const loadCollegeData = useCallback(async () => {
    const instId = profile.institutionId;
    if (!instId) return;
    try {
      const [memberSnap, deptSnap, inviteSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users'),
            where('institutionId', '==', instId),
            where('collegeAdminUid', '==', profile.uid),
            limit(50)
          )
        ),
        getDocs(
          query(
            collection(db, 'departments'),
            where('institutionId', '==', instId),
            where('collegeAdminUid', '==', profile.uid),
            limit(30)
          )
        ),
        getDocs(
          query(
            collection(db, 'roster_invites'),
            where('institutionId', '==', instId),
            where('collegeAdminUid', '==', profile.uid),
            limit(50)
          )
        ),
      ]);

      setMembers(memberSnap.docs.map((d) => d.data() as UserProfile));
      setDepartments(
        deptSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Department, 'id'>) }))
      );
      setInvites(
        inviteSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RosterInvite, 'id'>) }))
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users');
      } catch (wrapped) {
        showToast(
          wrapped instanceof Error ? wrapped.message : 'Unable to load college directory.',
          'error'
        );
      }
    }
  }, [profile.institutionId, profile.uid, showToast]);

  useEffect(() => {
    void loadCollegeData();
  }, [loadCollegeData]);

  const handleAssignRole = async (member: UserProfile, nextRole: CollegeRole) => {
    if (member.uid === profile.uid) return;
    if (!profile.institutionId || !profile.uid) {
      showToast('Missing college administrator context.', 'error');
      return;
    }
    setSaving(true);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      const dirRef = doc(db, 'directory_profiles', member.uid);
      const dirSnap = await getDoc(dirRef);
      const actorName =
        (profile.fullName || '').trim().length >= 2
          ? profile.fullName.trim().slice(0, 120)
          : 'College Admin';
      const targetLabel = (member.fullName || member.email || member.uid).trim();

      batch.update(doc(db, 'users', member.uid), { role: nextRole, updatedAt: now });
      if (dirSnap.exists()) {
        batch.update(dirRef, { role: nextRole, updatedAt: now });
      }
      batch.set(doc(collection(db, 'audit_logs')), {
        institutionId: profile.institutionId,
        collegeAdminUid: college?.adminUid || profile.collegeAdminUid || profile.uid,
        actorUid: profile.uid,
        actorName,
        action: 'member.role_updated',
        targetCollection: 'users',
        targetId: member.uid,
        details: `Assigned ${ROLE_LABELS[nextRole]} to ${targetLabel}`.slice(0, 500),
        createdAt: now,
      });

      await batch.commit();
      showToast(`Updated ${targetLabel} to ${ROLE_LABELS[nextRole]}.`, 'success');
      await loadCollegeData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${member.uid}`);
      } catch (wrapped) {
        showToast(wrapped instanceof Error ? wrapped.message : 'Role update failed.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.rollNumber || '').toLowerCase().includes(q)
    );
  });

  const isCoreAdminTab =
    activeNav === 'overview' ||
    activeNav === 'members' ||
    activeNav === 'departments' ||
    activeNav === 'csv';

  return (
    <AppShell
      workspaceTitle="College Administration"
      userName={profile.fullName}
      userEmail={profile.email}
      role="college_admin"
      collegeName={collegeName}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={(id) => {
        setActiveNav(id as AdminNavId);
        const label = navItems.find((n) => n.id === id)?.label || id;
        workspace.recordRecent(`admin_${id}`, label, 'Admin Tab');
      }}
      onGoHome={onGoHome}
      onLogout={onLogout}
    >
      <div className="space-y-6">
        {college && college.status !== 'active' && (
          <div className="cems-card p-4 text-xs leading-relaxed">
            <p className="font-semibold text-[#D97706]">
              College Status: {COLLEGE_STATUS_LABELS[college.status]}
            </p>
            <p className="text-[#5C615C] dark:text-[#A1A69F] mt-1">
              {college.status === 'pending'
                ? 'A Platform Admin must approve your college before students can join using your College Code.'
                : college.statusReason || 'Your college is currently suspended.'}
            </p>
          </div>
        )}

        {activeNav === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="cems-card p-6 space-y-4">
              <h2 className="text-base font-semibold">College Identity &amp; Join Code</h2>
              <div className="space-y-2 text-xs text-[#5C615C] dark:text-[#A1A69F]">
                <p>
                  Institution:{' '}
                  <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">
                    {collegeName}
                  </span>
                </p>
                <p>Status: {college ? COLLEGE_STATUS_LABELS[college.status] : 'Loading...'}</p>
                <p>Address: {college?.address || '-'}</p>
                <p>Official Email: {college?.officialEmail || '-'}</p>
              </div>
              {college && (
                <div className="flex items-center gap-2 pt-1">
                  <code className="text-sm font-mono font-semibold px-3 py-2 rounded-lg bg-[#F3EFE9] dark:bg-[#202420] border border-[#E5E0D8] dark:border-[#2A2F2A]">
                    {college.joinCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(college.joinCode);
                      showToast('College code copied.', 'info');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] min-h-[40px]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Code</span>
                  </button>
                </div>
              )}
            </div>

            <div className="cems-card p-6 space-y-3">
              <h2 className="text-base font-semibold">Live Campus Operations</h2>
              <div className="grid grid-cols-3 gap-4 pt-2">
                <div>
                  <p className="text-2xl font-bold tabular-nums">{members.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Accounts</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{workspace.clubs.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Clubs</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{workspace.events.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Events</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{departments.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Departments</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{invites.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Roster Rows</p>
                </div>
                <div>
                  <p className="text-2xl font-bold tabular-nums">{workspace.certificates.length}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Certificates</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeNav === 'members' && (
          <div className="cems-card overflow-hidden">
            <div className="p-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">College Members (Up to 50 shown)</h2>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or roll..."
                className="cems-input sm:w-64 text-xs"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Member</th>
                    <th className="px-4 py-2.5 font-medium">Department</th>
                    <th className="px-4 py-2.5 font-medium">Roll</th>
                    <th className="px-4 py-2.5 font-medium">Assigned Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                  {filteredMembers.map((m) => (
                    <tr key={m.uid}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{m.fullName}</p>
                        <p className="text-[#5C615C] dark:text-[#A1A69F]">{m.email}</p>
                      </td>
                      <td className="px-4 py-3">{m.department || '-'}</td>
                      <td className="px-4 py-3 font-mono">{m.rollNumber || '-'}</td>
                      <td className="px-4 py-3">
                        {m.uid === profile.uid ? (
                          <span className="font-medium">{ROLE_LABELS[m.role]}</span>
                        ) : (
                          <select
                            disabled={saving}
                            value={m.role}
                            onChange={(e) =>
                              void handleAssignRole(m, e.target.value as CollegeRole)
                            }
                            className="cems-input text-xs py-1.5 w-44"
                          >
                            <option value="student">Student</option>
                            <option value="faculty_coordinator">Faculty Coordinator</option>
                            <option value="club_lead">Club Lead / Core Team</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeNav === 'departments' && (
          <DepartmentsPanel
            institutionId={profile.institutionId}
            collegeAdminUid={profile.uid}
            departments={departments}
            onUpdated={loadCollegeData}
          />
        )}

        {activeNav === 'csv' && (
          <CsvRosterPanel
            institutionId={profile.institutionId}
            collegeAdminUid={profile.uid}
            invites={invites}
            onImported={loadCollegeData}
          />
        )}

        {!isCoreAdminTab && (
          <WorkspaceFeatureRouter
            tab={activeNav as FeatureTabId}
            profile={profile}
            collegeName={collegeName}
            workspace={workspace}
            onOpenPublicVerify={onOpenPublicVerify}
          />
        )}
      </div>
    </AppShell>
  );
}
