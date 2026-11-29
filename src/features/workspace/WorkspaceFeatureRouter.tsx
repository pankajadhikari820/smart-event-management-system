import React from 'react';
import { UserProfile } from '../../lib/types';
import { ClubsPanel } from '../clubs/ClubsPanel';
import { EventsPanel } from '../events/EventsPanel';
import { NotificationsPanel } from '../notifications/NotificationsPanel';
import { AttendancePanel } from '../attendance/AttendancePanel';
import { CertificatesPanel } from '../certificates/CertificatesPanel';
import { LeaderboardPanel } from '../community/LeaderboardPanel';
import { GalleryPanel } from '../community/GalleryPanel';
import { VolunteersPanel } from '../community/VolunteersPanel';
import { ReportsPanel } from '../reports/ReportsPanel';
import { DsaLabView } from '../dsa/DsaLabView';
import { useCollegeWorkspaceData } from './useCollegeWorkspaceData';

export type FeatureTabId =
  | 'clubs'
  | 'events'
  | 'attendance'
  | 'certificates'
  | 'volunteers'
  | 'leaderboard'
  | 'gallery'
  | 'notifications'
  | 'reports'
  | 'dsa_lab';

interface WorkspaceFeatureRouterProps {
  tab: FeatureTabId;
  profile: UserProfile;
  collegeName: string;
  workspace: ReturnType<typeof useCollegeWorkspaceData>;
  onOpenPublicVerify: (code: string) => void;
}

export function WorkspaceFeatureRouter({
  tab,
  profile,
  collegeName,
  workspace,
  onOpenPublicVerify,
}: WorkspaceFeatureRouterProps) {
  if (workspace.loadError) {
    return (
      <div className="cems-card p-5 text-xs text-[#DC2626] space-y-2">
        <p className="font-semibold">Workspace Sync Notice</p>
        <p>{workspace.loadError}</p>
      </div>
    );
  }

  switch (tab) {
    case 'clubs':
      return (
        <ClubsPanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          onRefresh={workspace.refresh}
          onClubCreatedOrApproved={workspace.notifyClubUpdate}
        />
      );
    case 'events':
      return (
        <EventsPanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          myRegistrations={workspace.myRegistrations}
          onRefresh={workspace.refresh}
          onEventLifecycle={workspace.notifyEventLifecycle}
        />
      );
    case 'attendance':
      return (
        <AttendancePanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          sessions={workspace.sessions}
          attendanceRecords={workspace.attendanceRecords}
          onRefresh={workspace.refresh}
        />
      );
    case 'certificates':
      return (
        <CertificatesPanel
          profile={profile}
          collegeName={collegeName}
          events={workspace.events}
          attendanceRecords={workspace.attendanceRecords}
          certificates={workspace.certificates}
          volunteerSignups={workspace.volunteerSignups}
          onRefresh={workspace.refresh}
          onCertificatesIssued={workspace.notifyCertificatesIssued}
          onOpenPublicVerify={onOpenPublicVerify}
        />
      );
    case 'volunteers':
      return (
        <VolunteersPanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          shifts={workspace.volunteerShifts}
          signups={workspace.volunteerSignups}
          onRefresh={workspace.refresh}
        />
      );
    case 'leaderboard':
      return (
        <LeaderboardPanel
          profiles={workspace.directoryProfiles}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          attendanceRecords={workspace.attendanceRecords}
          certificates={workspace.certificates}
          volunteerSignups={workspace.volunteerSignups}
          recentlyViewed={workspace.recentlyViewed}
        />
      );
    case 'gallery':
      return (
        <GalleryPanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          items={workspace.galleryItems}
          onRefresh={workspace.refresh}
        />
      );
    case 'notifications':
      return (
        <NotificationsPanel
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          notifications={workspace.notifications}
          announcements={workspace.announcements}
          onRefresh={workspace.refresh}
        />
      );
    case 'reports':
      return (
        <ReportsPanel
          collegeName={collegeName}
          clubs={workspace.clubs}
          events={workspace.events}
          attendanceRecords={workspace.attendanceRecords}
          certificates={workspace.certificates}
        />
      );
    case 'dsa_lab':
      return (
        <DsaLabView
          profile={profile}
          clubs={workspace.clubs}
          memberships={workspace.memberships}
          events={workspace.events}
          recentlyViewed={workspace.recentlyViewed}
        />
      );
  }
}
