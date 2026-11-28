import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  LayoutDashboard,
  MessageSquareWarning,
  Save,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCog,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AttendanceRecord,
  AuditLogEntry,
  CampusEvent,
  CertificateRecord,
  Club,
  ClubApplication,
  ClubMember,
  EventRegistration,
  Institution,
  InstitutionType,
  NotificationItem,
  UserProfile,
  UserRole,
} from '../types';
import {
  assignClubFaculty,
  exportRowsToCsv,
  reviewClubApplication,
  reviewFlaggedAttendance,
  revokeCertificate,
  seedInstitutionDemoRecords,
  updateClubStatus,
  updateEventStatus,
  updateInstitutionSettings,
  updateUserRoleInInstitution,
} from '../services/firestoreService';
import { useToast } from '../context/ToastContext';
import { downloadCertificatePdf } from '../utils/pdfCertificate';
import { AppShell, NavItem, WorkspacePortal } from '../components/layout/AppShell';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { MediaFrame } from '../components/ui/MediaFrame';
import {
  BarMetricChart,
  DoughnutDistributionChart,
} from '../components/charts/AnalyticsCharts';
import { NotificationsView } from '../components/shared/NotificationsView';
import { ProfileSettingsView } from '../components/shared/ProfileSettingsView';

interface InstitutionHeadDashboardProps {
  profile: UserProfile;
  institution: Institution | null;
  availablePortals: { id: WorkspacePortal; label: string }[];
  onSwitchPortal: (portal: WorkspacePortal) => void;
  clubs: Club[];
  clubApplications: ClubApplication[];
  clubMembers: ClubMember[];
  events: CampusEvent[];
  registrations: EventRegistration[];
  attendance: AttendanceRecord[];
  certificates: CertificateRecord[];
  institutionUsers: UserProfile[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  onGoPublicHome: () => void;
  onLogout: () => void;
}

export function InstitutionHeadDashboard({
  profile,
  institution,
  availablePortals,
  onSwitchPortal,
  clubs,
  clubApplications,
  clubMembers,
  events,
  registrations,
  attendance,
  certificates,
  institutionUsers,
  notifications,
  auditLogs,
  onGoPublicHome,
  onLogout,
}: InstitutionHeadDashboardProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [selectedApp, setSelectedApp] = useState<ClubApplication | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Confirm Dialog State
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'primary' | 'danger' | 'accent';
    requireReason: boolean;
    onConfirm: (reason?: string) => Promise<void>;
  } | null>(null);

  // Faculty Assignment Modal
  const [facultyModalClub, setFacultyModalClub] = useState<Club | null>(null);
  const [facultyUid, setFacultyUid] = useState('');

  // Institution Form State
  const [instName, setInstName] = useState(institution?.name || '');
  const [instType, setInstType] = useState<InstitutionType>(institution?.type || 'University');
  const [instEmail, setInstEmail] = useState(institution?.officialEmail || '');
  const [instPhone, setInstPhone] = useState(institution?.contactNumber || '');
  const [instAddress, setInstAddress] = useState(institution?.address || '');
  const [instWebsite, setInstWebsite] = useState(institution?.website || '');
  const [instLogoUrl, setInstLogoUrl] = useState(institution?.logoUrl || '');
  const [instAcademicYear, setInstAcademicYear] = useState(institution?.academicYear || '2026-2027');
  const [instJoinCode, setInstJoinCode] = useState(institution?.joinCode || '');

  useEffect(() => {
    if (!institution) return;
    setInstName(institution.name || '');
    setInstType(institution.type || 'University');
    setInstEmail(institution.officialEmail || '');
    setInstPhone(institution.contactNumber || '');
    setInstAddress(institution.address || '');
    setInstWebsite(institution.website || '');
    setInstLogoUrl(institution.logoUrl || '');
    setInstAcademicYear(institution.academicYear || '2026-2027');
    setInstJoinCode(institution.joinCode || '');
    setRequireClubApproval(institution.policies?.requireClubApproval ?? true);
    setRequireEventApproval(institution.policies?.requireEventApproval ?? true);
    setPracticeMinPercent(institution.policies?.practiceMinPercent ?? 75);
    setRequireEventDayPresent(institution.policies?.requireEventDayPresent ?? true);
    setCertificateTagline(institution.policies?.certificateTagline || '');
  }, [institution]);
  const [requireClubApproval, setRequireClubApproval] = useState(
    institution?.policies?.requireClubApproval ?? true
  );
  const [requireEventApproval, setRequireEventApproval] = useState(
    institution?.policies?.requireEventApproval ?? true
  );
  const [practiceMinPercent, setPracticeMinPercent] = useState(
    institution?.policies?.practiceMinPercent ?? 75
  );
  const [requireEventDayPresent, setRequireEventDayPresent] = useState(
    institution?.policies?.requireEventDayPresent ?? true
  );
  const [certificateTagline, setCertificateTagline] = useState(
    institution?.policies?.certificateTagline || ''
  );
  const [savingInst, setSavingInst] = useState(false);

  const pendingApps = useMemo(
    () => clubApplications.filter((a) => a.status === 'pending'),
    [clubApplications]
  );
  const pendingEvents = useMemo(
    () => events.filter((e) => e.status === 'pending_approval'),
    [events]
  );
  const flaggedAttendance = useMemo(
    () => attendance.filter((a) => a.status === 'flagged' || a.status === 'pending_review'),
    [attendance]
  );

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', group: 'Governance', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'institution', label: 'My Institution', group: 'Governance', icon: <Building2 className="w-4 h-4" /> },
    { id: 'clubs', label: 'Clubs', group: 'Governance', icon: <Users className="w-4 h-4" />, badge: clubs.length },
    {
      id: 'applications',
      label: 'Club Applications',
      group: 'Approvals',
      icon: <FileCheck2 className="w-4 h-4" />,
      badge: pendingApps.length,
    },
    {
      id: 'events',
      label: 'Event Approvals',
      group: 'Approvals',
      icon: <Calendar className="w-4 h-4" />,
      badge: pendingEvents.length,
    },
    { id: 'students', label: 'Students & Roles', group: 'Directory', icon: <UserCog className="w-4 h-4" /> },
    {
      id: 'attendance',
      label: 'Attendance Reports',
      group: 'Compliance',
      icon: <ClipboardCheck className="w-4 h-4" />,
      badge: flaggedAttendance.length,
    },
    { id: 'certificates', label: 'Certificates', group: 'Compliance', icon: <Award className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics & Audit', group: 'Insights', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      group: 'Workspace',
      icon: <Bell className="w-4 h-4" />,
      badge: notifications.filter((n) => !n.isRead).length,
    },
    { id: 'settings', label: 'Profile Settings', group: 'Workspace', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleSeedDemo = async () => {
    if (!institution) return;
    setSeeding(true);
    try {
      const res = await seedInstitutionDemoRecords(institution, profile);
      showToast(res.created ? 'Campus workspace populated' : 'Notice', res.created ? 'success' : 'info', res.message);
    } catch (err) {
      showToast('Seeding error', 'error', err instanceof Error ? err.message : 'Unable to seed demo records.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institution) return;
    setSavingInst(true);
    try {
      await updateInstitutionSettings({
        institution,
        updates: {
          name: instName || institution.name,
          type: instType,
          officialEmail: instEmail || institution.officialEmail || profile.email || '',
          contactNumber: instPhone || institution.contactNumber,
          address: instAddress || institution.address,
          website: instWebsite,
          logoUrl: instLogoUrl,
          academicYear: instAcademicYear,
          joinCode: instJoinCode || institution.joinCode,
          policies: {
            requireClubApproval,
            requireEventApproval,
            practiceMinPercent,
            requireEventDayPresent,
            certificateTagline,
          },
        },
        actor: profile,
      });
      showToast('Institution settings updated', 'success');
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setSavingInst(false);
    }
  };

  // Club Drill-Down Object
  const selectedClub = clubs.find((c) => c.id === selectedClubId) || null;

  // Analytics Data
  const clubCategoryStats = useMemo(() => {
    const map = new Map<string, number>();
    clubs.forEach((c) => map.set(c.category, (map.get(c.category) || 0) + 1));
    return { labels: Array.from(map.keys()), values: Array.from(map.values()) };
  }, [clubs]);

  const eventCapacityStats = useMemo(() => {
    const slice = events.slice(0, 6);
    return {
      labels: slice.map((e) => (e.title.length > 18 ? `${e.title.slice(0, 18)}…` : e.title)),
      registered: slice.map((e) => e.registeredCount),
      capacity: slice.map((e) => e.maxParticipants),
    };
  }, [events]);

  // Columns Definitions
  const clubColumns: ColumnDef<Club>[] = [
    {
      key: 'name',
      header: 'Club',
      sortable: true,
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <MediaFrame src={c.logoUrl} alt={c.name} className="w-8 h-8 rounded-lg shrink-0" />
          <div>
            <p className="font-semibold text-xs">{c.name}</p>
            <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{c.category}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'president',
      header: 'President & Faculty',
      render: (c) => (
        <div className="text-xs">
          <p className="font-medium">{c.presidentName}</p>
          <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
            Faculty: {c.facultyCoordinatorName || 'Unassigned'}
          </p>
        </div>
      ),
    },
    {
      key: 'members',
      header: 'Members',
      align: 'right',
      sortable: true,
      sortValue: (c) => c.memberCount,
      render: (c) => <span className="font-mono text-xs">{c.memberCount}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <StatusBadge status={c.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (c) => (
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="outline"
            icon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => setSelectedClubId(c.id)}
          >
            Inspect
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setFacultyModalClub(c);
              setFacultyUid(c.facultyCoordinatorUid || institutionUsers[0]?.uid || '');
            }}
          >
            Faculty
          </Button>
          {c.status === 'approved' ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: `Suspend ${c.name}?`,
                  description: 'Suspended clubs cannot create or host events until reactivated.',
                  confirmLabel: 'Suspend Club',
                  variant: 'danger',
                  requireReason: true,
                  onConfirm: async (reason) => {
                    await updateClubStatus({ club: c, status: 'suspended', rejectionReason: reason, actor: profile });
                    showToast('Club suspended', 'warning');
                  },
                })
              }
            >
              Suspend
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={async () => {
                await updateClubStatus({ club: c, status: 'approved', actor: profile });
                showToast('Club reactivated', 'success');
              }}
            >
              Approve
            </Button>
          )}
        </div>
      ),
    },
  ];

  const appColumns: ColumnDef<ClubApplication>[] = [
    {
      key: 'clubName',
      header: 'Proposed Club',
      sortable: true,
      sortValue: (a) => a.clubName,
      render: (a) => (
        <div>
          <p className="font-semibold text-xs">{a.clubName}</p>
          <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{a.category}</p>
        </div>
      ),
    },
    {
      key: 'applicant',
      header: 'Proposed President',
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium">{a.proposedPresidentName}</p>
          <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
            {a.presidentEmail || a.contactInfo || 'Student Applicant'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => <StatusBadge status={a.status} />,
    },
    {
      key: 'actions',
      header: 'Review',
      render: (a) => (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" icon={<Eye className="w-3.5 h-3.5" />} onClick={() => setSelectedApp(a)}>
            Details
          </Button>
          {a.status === 'pending' && institution && (
            <>
              <Button
                size="sm"
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                onClick={async () => {
                  await reviewClubApplication({
                    application: a,
                    institution,
                    decision: 'approved',
                    reviewReason: 'Approved by Institution Head',
                    actor: profile,
                  });
                  showToast('Club approved & initialized', 'success', `${a.clubName} workspace is live.`);
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: `Request Changes for ${a.clubName}`,
                    description: 'Send revision feedback so the applicant can resubmit.',
                    confirmLabel: 'Send Revision Request',
                    variant: 'accent',
                    requireReason: true,
                    onConfirm: async (reason) => {
                      await reviewClubApplication({
                        application: a,
                        institution,
                        decision: 'changes_requested',
                        reviewReason: reason || 'Please expand club charter and faculty mentor details.',
                        actor: profile,
                      });
                      showToast('Changes requested', 'info');
                    },
                  })
                }
              >
                Changes
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: `Reject Application: ${a.clubName}?`,
                    description: 'Provide a formal reason for declining this club proposal.',
                    confirmLabel: 'Reject Application',
                    variant: 'danger',
                    requireReason: true,
                    onConfirm: async (reason) => {
                      await reviewClubApplication({
                        application: a,
                        institution,
                        decision: 'rejected',
                        reviewReason: reason || 'Declined by Institution Head.',
                        actor: profile,
                      });
                      showToast('Application rejected', 'warning');
                    },
                  })
                }
              >
                Reject
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const eventColumns: ColumnDef<CampusEvent>[] = [
    {
      key: 'title',
      header: 'Event',
      sortable: true,
      sortValue: (e) => e.title,
      render: (e) => (
        <div>
          <p className="font-semibold text-xs">{e.title}</p>
          <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
            {e.clubName} · {e.venue}
          </p>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Schedule',
      render: (e) => <span className="font-mono text-xs">{e.startDate}</span>,
    },
    {
      key: 'seats',
      header: 'Capacity',
      align: 'right',
      render: (e) => (
        <span className="font-mono text-xs">
          {e.registeredCount}/{e.maxParticipants}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => <StatusBadge status={e.status} />,
    },
    {
      key: 'actions',
      header: 'Decision',
      render: (e) => (
        <div className="flex flex-wrap gap-1.5">
          {e.status === 'pending_approval' && (
            <>
              <Button
                size="sm"
                onClick={async () => {
                  await updateEventStatus({ event: e, status: 'registration_open', actor: profile });
                  showToast('Event approved & opened for registration', 'success');
                }}
              >
                Approve &amp; Open
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: `Decline "${e.title}"?`,
                    description: 'Provide a reason for declining or cancelling this event.',
                    confirmLabel: 'Cancel Event',
                    variant: 'danger',
                    requireReason: true,
                    onConfirm: async (reason) => {
                      await updateEventStatus({ event: e, status: 'cancelled', rejectionReason: reason, actor: profile });
                      showToast('Event cancelled', 'warning');
                    },
                  })
                }
              >
                Decline
              </Button>
            </>
          )}
          {e.status !== 'cancelled' && e.status !== 'completed' && e.status !== 'pending_approval' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: `Cancel "${e.title}"?`,
                  description: 'Students and organizers will be notified.',
                  confirmLabel: 'Cancel Event',
                  variant: 'danger',
                  requireReason: true,
                  onConfirm: async (reason) => {
                    await updateEventStatus({ event: e, status: 'cancelled', rejectionReason: reason, actor: profile });
                    showToast('Event cancelled', 'warning');
                  },
                })
              }
            >
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppShell
      profile={profile}
      institution={institution}
      activePortal="institution_head"
      availablePortals={availablePortals}
      onSwitchPortal={onSwitchPortal}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id);
        setSelectedClubId(null);
      }}
      notifications={notifications}
      onGoPublicHome={onGoPublicHome}
      onLogout={onLogout}
    >
      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <PageHeader
            title={`Institution Overview · ${institution?.name || profile.institutionName}`}
            subtitle={`Isolated tenant workspace · Join Code: ${institution?.joinCode || 'Pending'}`}
            breadcrumbs={[{ label: 'Institution Head' }, { label: 'Overview' }]}
            actions={
              clubs.length === 0 ? (
                <Button size="sm" loading={seeding} icon={<Sparkles className="w-4 h-4" />} onClick={handleSeedDemo}>
                  Populate Institution Demo Data
                </Button>
              ) : (
                <Button size="sm" variant="outline" icon={<Building2 className="w-4 h-4" />} onClick={() => setActiveTab('institution')}>
                  Configure Policies
                </Button>
              )
            }
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Clubs', value: clubs.filter((c) => c.status === 'approved').length, sub: `${pendingApps.length} pending review`, color: 'text-[#1F4A38] dark:text-[#86C4A6]' },
              { label: 'Institution Members', value: institutionUsers.length, sub: `${registrations.filter((r) => r.status === 'confirmed').length} event passes`, color: 'text-[#1C1E1C] dark:text-[#F2EFE9]' },
              { label: 'Events Hosted', value: events.length, sub: `${pendingEvents.length} awaiting approval`, color: 'text-[#C86442] dark:text-[#DF7B57]' },
              { label: 'Certificates Issued', value: certificates.filter((c) => c.status === 'valid').length, sub: `${flaggedAttendance.length} flagged scans`, color: 'text-[#4A3E73] dark:text-[#CFC6EE]' },
            ].map((kpi) => (
              <div key={kpi.label} className="cems-card p-5 space-y-1">
                <p className="text-xs font-medium text-[#5C615C] dark:text-[#A1A69F]">{kpi.label}</p>
                <p className={`text-2xl sm:text-3xl font-bold font-display tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
                <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 cems-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display">Event Registrations vs Capacity</h3>
                <Button size="sm" variant="ghost" onClick={() => setActiveTab('events')}>
                  View All Events
                </Button>
              </div>
              {eventCapacityStats.labels.length > 0 ? (
                <BarMetricChart
                  labels={eventCapacityStats.labels}
                  values={eventCapacityStats.registered}
                  datasetLabel="Registered"
                  secondaryValues={eventCapacityStats.capacity}
                  secondaryLabel="Max Capacity"
                />
              ) : (
                <EmptyState
                  icon={<Calendar className="w-5 h-5" />}
                  title="No Events Yet"
                  description="Populate demo data or approve your first club to publish campus events."
                  actionLabel="Populate Demo Workspace"
                  onAction={handleSeedDemo}
                />
              )}
            </div>

            <div className="lg:col-span-5 cems-card p-5 space-y-4">
              <h3 className="text-sm font-bold font-display">Clubs by Category</h3>
              {clubCategoryStats.labels.length > 0 ? (
                <DoughnutDistributionChart
                  labels={clubCategoryStats.labels}
                  values={clubCategoryStats.values}
                />
              ) : (
                <EmptyState
                  icon={<Users className="w-5 h-5" />}
                  title="No Chartered Clubs"
                  description="Approved student clubs will chart here by category."
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* MY INSTITUTION */}
      {activeTab === 'institution' && institution && (
        <div className="space-y-6 max-w-4xl">
          <PageHeader
            title="Institution Profile & Governance Policies"
            subtitle="Configure institutional branding, student join code, and minimum attendance compliance thresholds."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'My Institution' },
            ]}
            onBack={() => setActiveTab('overview')}
          />

          <form onSubmit={handleSaveInstitution} className="cems-card p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Institution Name</label>
                <input type="text" required value={instName} onChange={(e) => setInstName(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Institution Type</label>
                <select value={instType} onChange={(e) => setInstType(e.target.value as InstitutionType)} className="cems-input">
                  <option value="University">University</option>
                  <option value="College">College</option>
                  <option value="School">School</option>
                  <option value="Other Organization">Other Organization</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Official Email</label>
                <input type="email" required value={instEmail} onChange={(e) => setInstEmail(e.target.value)} placeholder="office@campus.edu" className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Contact Number</label>
                <input type="text" required value={instPhone} onChange={(e) => setInstPhone(e.target.value)} className="cems-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Campus Address</label>
                <input type="text" required value={instAddress} onChange={(e) => setInstAddress(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Website</label>
                <input type="url" value={instWebsite} onChange={(e) => setInstWebsite(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Logo Image URL</label>
                <input type="text" value={instLogoUrl} onChange={(e) => setInstLogoUrl(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Academic Year</label>
                <input type="text" value={instAcademicYear} onChange={(e) => setInstAcademicYear(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Student Join Code</label>
                <input type="text" required value={instJoinCode} onChange={(e) => setInstJoinCode(e.target.value)} className="cems-input font-mono uppercase" />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E0D8] dark:border-[#2A2F2A] space-y-4">
              <h3 className="text-sm font-bold font-display">Attendance &amp; Approval Policies</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] cursor-pointer">
                  <input type="checkbox" checked={requireClubApproval} onChange={(e) => setRequireClubApproval(e.target.checked)} className="accent-[#1F4A38] w-4 h-4" />
                  <span>Require Institution Head approval for new clubs</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] cursor-pointer">
                  <input type="checkbox" checked={requireEventApproval} onChange={(e) => setRequireEventApproval(e.target.checked)} className="accent-[#1F4A38] w-4 h-4" />
                  <span>Require Institution Head approval to publish events</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] cursor-pointer">
                  <input type="checkbox" checked={requireEventDayPresent} onChange={(e) => setRequireEventDayPresent(e.target.checked)} className="accent-[#1F4A38] w-4 h-4" />
                  <span>Require Event Day presence for certificates</span>
                </label>
                <div>
                  <label className="block text-xs font-medium mb-1">Minimum Practice Attendance (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={practiceMinPercent}
                    onChange={(e) => setPracticeMinPercent(Number(e.target.value))}
                    className="cems-input font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Default Certificate Citation Tagline</label>
                <input
                  type="text"
                  value={certificateTagline}
                  onChange={(e) => setCertificateTagline(e.target.value)}
                  className="cems-input"
                />
              </div>
            </div>

            <Button type="submit" loading={savingInst} icon={<Save className="w-4 h-4" />}>
              Save Institution Configuration
            </Button>
          </form>
        </div>
      )}

      {/* CLUBS + DRILL-DOWN */}
      {activeTab === 'clubs' && !selectedClub && (
        <div className="space-y-6">
          <PageHeader
            title="Institution Clubs Directory"
            subtitle="Inspect clubs, assign faculty coordinators, review member counts, or suspend/reactivate status."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Clubs' },
            ]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={clubs}
            columns={clubColumns}
            keyExtractor={(c) => c.id}
            searchPlaceholder="Search clubs by name, category, or president..."
            searchText={(c) => `${c.name} ${c.category} ${c.presidentName}`}
            emptyComponent={
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="No Clubs Registered"
                description="Approve incoming club applications or populate institution sample data."
                actionLabel="Populate Sample Clubs"
                onAction={handleSeedDemo}
              />
            }
          />
        </div>
      )}

      {activeTab === 'clubs' && selectedClub && (
        <div className="space-y-6">
          <PageHeader
            title={selectedClub.name}
            subtitle={`${selectedClub.category} · President: ${selectedClub.presidentName} · Faculty: ${selectedClub.facultyCoordinatorName || 'Unassigned'}`}
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Clubs', onClick: () => setSelectedClubId(null) },
              { label: selectedClub.name },
            ]}
            onBack={() => setSelectedClubId(null)}
            backLabel="Back to Clubs"
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cems-card p-5 space-y-3">
              <h3 className="text-sm font-bold font-display">Club Charter &amp; Leadership</h3>
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">{selectedClub.description}</p>
              <div className="pt-2 space-y-2">
                <p className="text-xs font-semibold">Active Officers &amp; Members</p>
                {clubMembers
                  .filter((m) => m.clubId === selectedClub.id && m.membershipStatus === 'active')
                  .map((m) => (
                    <div key={m.id} className="p-2.5 rounded-lg bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between text-xs">
                      <span className="font-medium">{m.userName}</span>
                      <StatusBadge status="active" label={m.position} />
                    </div>
                  ))}
              </div>
            </div>
            <div className="cems-card p-5 space-y-3">
              <h3 className="text-sm font-bold font-display">Club Events</h3>
              {events.filter((e) => e.clubId === selectedClub.id).length === 0 ? (
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No events created by this club yet.</p>
              ) : (
                events
                  .filter((e) => e.clubId === selectedClub.id)
                  .map((e) => (
                    <div key={e.id} className="p-3 rounded-lg bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold">{e.title}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{e.startDate} · {e.venue}</p>
                      </div>
                      <StatusBadge status={e.status} />
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CLUB APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-6">
          <PageHeader
            title="New Club Proposals & Approvals"
            subtitle="Students can submit club applications; approving automatically creates the club workspace and assigns the applicant as Club President."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Club Applications' },
            ]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={clubApplications}
            columns={appColumns}
            keyExtractor={(a) => a.id}
            searchPlaceholder="Search club proposals..."
            searchText={(a) => `${a.clubName} ${a.proposedPresidentName} ${a.category}`}
            emptyComponent={
              <EmptyState
                icon={<FileCheck2 className="w-5 h-5" />}
                title="No Club Applications"
                description="Incoming student requests to charter new clubs will appear here."
              />
            }
          />
        </div>
      )}

      {/* EVENT APPROVALS */}
      {activeTab === 'events' && (
        <div className="space-y-6">
          <PageHeader
            title="Institutional Event Oversight & Approvals"
            subtitle="Review events submitted by clubs before opening student registration."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Event Approvals' },
            ]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={events}
            columns={eventColumns}
            keyExtractor={(e) => e.id}
            searchPlaceholder="Search events or clubs..."
            searchText={(e) => `${e.title} ${e.clubName} ${e.venue}`}
          />
        </div>
      )}

      {/* STUDENTS & ROLES */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          <PageHeader
            title="Institution Students & Role Directory"
            subtitle="Manage members bound to your institution and designate Faculty Coordinators or Club Officers."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Students & Roles' },
            ]}
            onBack={() => setActiveTab('overview')}
            actions={
              <Button
                size="sm"
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  exportRowsToCsv(
                    'institution-directory.csv',
                    ['Name', 'Student ID', 'Department', 'Role'],
                    institutionUsers.map((u) => [u.fullName, u.studentId || '', u.department || '', u.role])
                  )
                }
              >
                Export CSV
              </Button>
            }
          />
          <DataTable
            data={institutionUsers}
            keyExtractor={(u) => u.uid}
            searchPlaceholder="Search students by name, ID, or department..."
            searchText={(u) => `${u.fullName} ${u.studentId || ''} ${u.department || ''} ${u.role}`}
            columns={[
              {
                key: 'name',
                header: 'Member',
                sortable: true,
                sortValue: (u) => u.fullName,
                render: (u) => (
                  <div>
                    <p className="font-semibold text-xs">{u.fullName}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] font-mono">
                      {u.studentId || 'No ID'} · {u.department || 'General'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Institutional Role',
                render: (u) => <StatusBadge status="active" label={u.role} />,
              },
              {
                key: 'assign',
                header: 'Update Role',
                render: (u) =>
                  u.uid === profile.uid || u.role === 'Institution Head' || u.role === 'Platform Admin' ? (
                    <span className="text-xs text-[#5C615C]">Owner / Protected</span>
                  ) : (
                    <select
                      aria-label={`Change role for ${u.fullName}`}
                      value={u.role}
                      onChange={async (e) => {
                        await updateUserRoleInInstitution({
                          targetUser: u,
                          newRole: e.target.value as UserRole,
                          actor: profile,
                        });
                        showToast('Role updated', 'success', `${u.fullName} is now ${e.target.value}.`);
                      }}
                      className="cems-input text-xs py-1 max-w-[180px]"
                    >
                      <option value="Student">Student</option>
                      <option value="Faculty Coordinator">Faculty Coordinator</option>
                      <option value="Club Officer">Club Officer</option>
                    </select>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* ATTENDANCE REPORTS */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <PageHeader
            title="Institution Attendance & Flagged Audit Queue"
            subtitle="Inspect attendance across all clubs and resolve flagged QR check-ins."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Attendance Reports' },
            ]}
            onBack={() => setActiveTab('overview')}
            actions={
              <Button
                size="sm"
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  exportRowsToCsv(
                    'institution-attendance.csv',
                    ['Student', 'Session', 'Type', 'Method', 'Status', 'Flag Reason'],
                    attendance.map((a) => [a.studentName, a.sessionTitle, a.sessionType, a.verificationMethod, a.status, a.flagReason || ''])
                  )
                }
              >
                Export CSV
              </Button>
            }
          />
          <DataTable
            data={attendance}
            keyExtractor={(a) => a.id}
            searchPlaceholder="Search student, session, or status..."
            searchText={(a) => `${a.studentName} ${a.sessionTitle} ${a.status} ${a.verificationMethod}`}
            columns={[
              {
                key: 'student',
                header: 'Student',
                render: (a) => (
                  <div>
                    <p className="font-semibold text-xs">{a.studentName}</p>
                    <p className="text-[11px] font-mono text-[#5C615C] dark:text-[#A1A69F]">{a.studentId || a.userId.slice(0, 8)}</p>
                  </div>
                ),
              },
              {
                key: 'session',
                header: 'Session',
                render: (a) => (
                  <div className="text-xs">
                    <p>{a.sessionTitle}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] capitalize">{a.verificationMethod.replace(/_/g, ' ')}</p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (a) => <StatusBadge status={a.status} />,
              },
              {
                key: 'actions',
                header: 'Audit Review',
                render: (a) =>
                  a.status === 'flagged' || a.status === 'pending_review' ? (
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        onClick={async () => {
                          await reviewFlaggedAttendance({
                            record: a,
                            newStatus: 'present',
                            reviewNote: 'Verified by Institution Head',
                            actor: profile,
                          });
                          showToast('Approved as Present', 'success');
                        }}
                      >
                        Approve Present
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          await reviewFlaggedAttendance({
                            record: a,
                            newStatus: 'absent',
                            reviewNote: 'Rejected by Institution Head',
                            actor: profile,
                          });
                          showToast('Marked Absent', 'warning');
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-[#5C615C]">Verified</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* CERTIFICATES */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          <PageHeader
            title="Institution Certificate Registry"
            subtitle="Audit, download, or revoke digital certificates issued under your institution."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Certificates' },
            ]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={certificates}
            keyExtractor={(c) => c.id}
            searchPlaceholder="Search certificate code, student, or event..."
            searchText={(c) => `${c.certificateCode} ${c.studentName} ${c.eventTitle} ${c.clubName}`}
            columns={[
              {
                key: 'code',
                header: 'Credential ID',
                render: (c) => <span className="font-mono text-xs font-semibold">{c.certificateCode}</span>,
              },
              {
                key: 'recipient',
                header: 'Recipient & Event',
                render: (c) => (
                  <div className="text-xs">
                    <p className="font-semibold">{c.studentName}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{c.eventTitle} ({c.clubName})</p>
                  </div>
                ),
              },
              { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
              {
                key: 'actions',
                header: 'Actions',
                render: (c) => (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" icon={<Download className="w-3.5 h-3.5" />} onClick={() => downloadCertificatePdf(c)}>
                      PDF
                    </Button>
                    {c.status === 'valid' && (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: `Revoke Certificate ${c.certificateCode}?`,
                            description: 'Public verification will immediately display Revoked.',
                            confirmLabel: 'Revoke',
                            variant: 'danger',
                            requireReason: true,
                            onConfirm: async (reason) => {
                              await revokeCertificate({ certificate: c, reason: reason || 'Revoked by Head', actor: profile });
                              showToast('Certificate revoked', 'warning');
                            },
                          })
                        }
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ANALYTICS & AUDIT LOG */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <PageHeader
            title="Institutional Analytics & Audit Trail"
            subtitle="Every sensitive approval, role assignment, attendance override, and revocation is recorded."
            breadcrumbs={[
              { label: 'Institution Head', onClick: () => setActiveTab('overview') },
              { label: 'Analytics & Audit' },
            ]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={auditLogs}
            keyExtractor={(l) => l.id}
            searchPlaceholder="Search audit log..."
            searchText={(l) => `${l.action} ${l.actorName} ${l.details}`}
            columns={[
              { key: 'action', header: 'Action', render: (l) => <span className="font-mono text-xs font-semibold">{l.action}</span> },
              { key: 'actor', header: 'Actor', render: (l) => <span className="text-xs">{l.actorName}</span> },
              { key: 'details', header: 'Audit Summary', render: (l) => <span className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{l.details}</span> },
            ]}
          />
        </div>
      )}

      {activeTab === 'notifications' && <NotificationsView notifications={notifications} clubs={clubs} />}
      {activeTab === 'settings' && <ProfileSettingsView />}

      {/* Application Detail Modal */}
      <Modal
        open={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        title={selectedApp?.clubName || 'Club Application'}
        subtitle={selectedApp ? `Category: ${selectedApp.category} · Submitted by ${selectedApp.proposedPresidentName}` : undefined}
      >
        {selectedApp && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Status</span>
              <StatusBadge status={selectedApp.status} />
            </div>
            <div>
              <p className="font-semibold mb-1">Description &amp; Mission</p>
              <p className="text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">{selectedApp.description}</p>
            </div>
            <div>
              <p className="font-semibold mb-1">Justification / Reason for Starting Club</p>
              <p className="text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">{selectedApp.reason}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A]">
              <div>
                <span className="text-[#5C615C] block">Proposed President</span>
                <span className="font-semibold">{selectedApp.proposedPresidentName}</span>
              </div>
              <div>
                <span className="text-[#5C615C] block">Suggested Faculty</span>
                <span>{selectedApp.facultyCoordinatorName || 'Pending'}</span>
              </div>
              <div>
                <span className="text-[#5C615C] block">President Email</span>
                <span>{selectedApp.presidentEmail || 'N/A'}</span>
              </div>
              <div>
                <span className="text-[#5C615C] block">Contact</span>
                <span>{selectedApp.contactInfo || 'N/A'}</span>
              </div>
            </div>
            {selectedApp.reviewReason && (
              <div className="p-3 rounded-xl bg-[#FBF0EC] dark:bg-[#331C18] text-[#9A4B2C] dark:text-[#EAA082] flex items-start gap-2">
                <MessageSquareWarning className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Review Note: {selectedApp.reviewReason}</span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Assign Faculty Modal */}
      <Modal
        open={Boolean(facultyModalClub)}
        onClose={() => setFacultyModalClub(null)}
        title={`Assign Faculty Coordinator · ${facultyModalClub?.name || ''}`}
      >
        {facultyModalClub && (
          <div className="space-y-4">
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Select any registered member in your institution to act as official Faculty Coordinator for this club.
            </p>
            <select
              value={facultyUid}
              onChange={(e) => setFacultyUid(e.target.value)}
              className="cems-input"
            >
              {institutionUsers.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.fullName} ({u.role})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFacultyModalClub(null)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const fac = institutionUsers.find((u) => u.uid === facultyUid);
                  if (!fac) return;
                  await assignClubFaculty({ club: facultyModalClub, faculty: fac, actor: profile });
                  showToast('Faculty coordinator assigned', 'success');
                  setFacultyModalClub(null);
                }}
              >
                Save Faculty Assignment
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          confirmVariant={confirmState.variant}
          requireReason={confirmState.requireReason}
        />
      )}
    </AppShell>
  );
}
