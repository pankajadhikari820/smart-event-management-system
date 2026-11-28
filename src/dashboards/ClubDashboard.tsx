import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  DollarSign,
  Download,
  Edit3,
  Eye,
  LayoutDashboard,
  Megaphone,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AnnouncementItem,
  AttendanceRecord,
  CampusEvent,
  CertificateRecord,
  CLUB_CATEGORIES,
  Club,
  ClubMember,
  ClubPermissionKey,
  ClubPermissions,
  DEFAULT_CLUB_POSITIONS,
  defaultPermissionsForPosition,
  EventFeedback,
  EventRegistration,
  EventWaitlistEntry,
  Institution,
  NotificationItem,
  PERMISSION_GROUPS,
  PracticeSession,
  UserProfile,
} from '../types';
import {
  addClubFinanceEntry,
  addCustomClubPosition,
  createEvent,
  createPracticeSession,
  deleteAnnouncement,
  deleteDraftEvent,
  exportRowsToCsv,
  hasClubPermission,
  inviteClubMember,
  issueCertificateRecord,
  promoteNextWaitlistedStudent,
  publishAnnouncement,
  recordAttendance,
  reissueCertificate,
  removeClubMember,
  reviewFlaggedAttendance,
  revokeCertificate,
  updateAnnouncement,
  updateClubDetails,
  updateClubMemberPermissions,
  updateEventStatus,
  updateSessionStatus,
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
import { QrAttendanceGenerator } from '../components/qr/QrAttendanceGenerator';
import { ClubStudentQrScanner } from '../components/qr/ClubStudentQrScanner';
import { BarMetricChart } from '../components/charts/AnalyticsCharts';
import { NotificationsView } from '../components/shared/NotificationsView';
import { ProfileSettingsView } from '../components/shared/ProfileSettingsView';

interface ClubDashboardProps {
  profile: UserProfile;
  institution: Institution | null;
  availablePortals: { id: WorkspacePortal; label: string }[];
  onSwitchPortal: (portal: WorkspacePortal) => void;
  managedClubs: Club[];
  clubMembers: ClubMember[];
  institutionUsers: UserProfile[];
  events: CampusEvent[];
  sessions: PracticeSession[];
  registrations: EventRegistration[];
  waitlistEntries: EventWaitlistEntry[];
  attendance: AttendanceRecord[];
  certificates: CertificateRecord[];
  announcements: AnnouncementItem[];
  financeEntries: import('../types').ClubFinanceEntry[];
  feedbackList: EventFeedback[];
  notifications: NotificationItem[];
  pendingInvitations: ClubMember[];
  isHeadOrPlatformAdmin: boolean;
  onGoPublicHome: () => void;
  onLogout: () => void;
}

export function ClubDashboard({
  profile,
  institution,
  availablePortals,
  onSwitchPortal,
  managedClubs,
  clubMembers,
  institutionUsers,
  events,
  sessions,
  registrations,
  waitlistEntries,
  attendance,
  certificates,
  announcements,
  financeEntries,
  feedbackList,
  notifications,
  pendingInvitations,
  isHeadOrPlatformAdmin,
  onGoPublicHome,
  onLogout,
}: ClubDashboardProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedClubId, setSelectedClubId] = useState(managedClubs[0]?.id || '');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [qrModeTab, setQrModeTab] = useState<'method_a' | 'method_b' | 'manual'>('method_a');

  useEffect(() => {
    if (managedClubs.length > 0 && !managedClubs.some((c) => c.id === selectedClubId)) {
      setSelectedClubId(managedClubs[0].id);
    }
  }, [managedClubs, selectedClubId]);

  const activeClub = managedClubs.find((c) => c.id === selectedClubId) || managedClubs[0] || null;
  const activeClubMembers = useMemo(
    () => clubMembers.filter((m) => m.clubId === activeClub?.id),
    [clubMembers, activeClub]
  );
  const myMembership = activeClubMembers.find(
    (m) => m.userId === profile.uid && m.membershipStatus === 'active'
  );
  const authorizedClubUids = useMemo(
    () => activeClubMembers.filter((m) => m.membershipStatus === 'active').map((m) => m.userId),
    [activeClubMembers]
  );

  const can = (perm: ClubPermissionKey) =>
    hasClubPermission(myMembership, activeClub, profile.uid, perm, isHeadOrPlatformAdmin);

  const isPresidentOrHead =
    isHeadOrPlatformAdmin ||
    activeClub?.presidentUid === profile.uid ||
    myMembership?.position.trim().toLowerCase() === 'president';

  // Scoped records for activeClub
  const cEvents = useMemo(() => events.filter((e) => e.clubId === activeClub?.id), [events, activeClub]);
  const cSessions = useMemo(() => sessions.filter((s) => s.clubId === activeClub?.id), [sessions, activeClub]);
  const cRegs = useMemo(() => registrations.filter((r) => r.clubId === activeClub?.id), [registrations, activeClub]);
  const cWaitlist = useMemo(() => waitlistEntries.filter((w) => w.clubId === activeClub?.id && w.status === 'waiting'), [waitlistEntries, activeClub]);
  const cAttendance = useMemo(() => attendance.filter((a) => a.clubId === activeClub?.id), [attendance, activeClub]);
  const cCerts = useMemo(() => certificates.filter((c) => c.clubId === activeClub?.id), [certificates, activeClub]);
  const cAnnouncements = useMemo(() => announcements.filter((a) => a.clubId === activeClub?.id), [announcements, activeClub]);
  const cFinance = useMemo(() => financeEntries.filter((f) => f.clubId === activeClub?.id), [financeEntries, activeClub]);
  const cFeedback = useMemo(() => feedbackList.filter((f) => f.clubId === activeClub?.id), [feedbackList, activeClub]);

  const financeSummary = useMemo(() => {
    const income = cFinance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0);
    const expense = cFinance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0);
    return { income, expense, net: income - expense };
  }, [cFinance]);

  const allPositionOptions = useMemo(() => {
    const custom = activeClub?.customPositions || [];
    return Array.from(new Set([...DEFAULT_CLUB_POSITIONS, ...custom]));
  }, [activeClub]);

  // Modals & Form States
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'primary' | 'danger' | 'accent';
    requireReason: boolean;
    onConfirm: (reason?: string) => Promise<void>;
  } | null>(null);

  // My Club Details Edit
  const [clubNameEdit, setClubNameEdit] = useState(activeClub?.name || '');
  const [clubDescEdit, setClubDescEdit] = useState(activeClub?.description || '');
  const [clubCatEdit, setClubCatEdit] = useState(activeClub?.category || 'Technical');
  const [clubEmailEdit, setClubEmailEdit] = useState(activeClub?.contactEmail || '');
  const [clubLogoEdit, setClubLogoEdit] = useState(activeClub?.logoUrl || '');

  useEffect(() => {
    if (activeClub) {
      setClubNameEdit(activeClub.name);
      setClubDescEdit(activeClub.description);
      setClubCatEdit(activeClub.category);
      setClubEmailEdit(activeClub.contactEmail || '');
      setClubLogoEdit(activeClub.logoUrl || '');
    }
  }, [activeClub]);

  // Custom Position & Invite Member
  const [newCustomPosition, setNewCustomPosition] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteUserUid, setInviteUserUid] = useState('');
  const [invitePosition, setInvitePosition] = useState('Event Manager');
  const [invitePerms, setInvitePerms] = useState<ClubPermissions>(() => defaultPermissionsForPosition('Event Manager'));
  const [inviteResp, setInviteResp] = useState('');
  const [activateNow, setActivateNow] = useState(false);

  // Edit Permissions Modal
  const [editMemberTarget, setEditMemberTarget] = useState<ClubMember | null>(null);
  const [editMemberPos, setEditMemberPos] = useState('');
  const [editMemberPerms, setEditMemberPerms] = useState<ClubPermissions>(() => defaultPermissionsForPosition('Member'));
  const [editMemberResp, setEditMemberResp] = useState('');

  // Create Event Modal
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evCategory, setEvCategory] = useState(activeClub?.category || 'Technical');
  const [evType, setEvType] = useState('Workshop');
  const [evStartDate, setEvStartDate] = useState('2026-12-20');
  const [evEndDate, setEvEndDate] = useState('2026-12-20');
  const [evDeadline, setEvDeadline] = useState('2026-12-18');
  const [evMaxSeats, setEvMaxSeats] = useState(100);
  const [evBanner, setEvBanner] = useState('/src/assets/images/event_hackathon_1795786384154.jpg');
  const [evInstructions, setEvInstructions] = useState('');

  // Create Practice Session Modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessEventId, setSessEventId] = useState('');
  const [sessTitle, setSessTitle] = useState('');
  const [sessDate, setSessDate] = useState('2026-12-15');
  const [sessStart, setSessStart] = useState('15:00');
  const [sessEnd, setSessEnd] = useState('17:00');
  const [sessLoc, setSessLoc] = useState('');
  const [sessType, setSessType] = useState<'practice' | 'event_day'>('practice');

  // Manual Attendance Audit Form
  const [manualSessId, setManualSessId] = useState('');
  const [manualStudentUid, setManualStudentUid] = useState('');
  const [manualStatus, setManualStatus] = useState<'present' | 'absent'>('present');
  const [manualReason, setManualReason] = useState('');

  // Certificates Eligibility State
  const [certEventId, setCertEventId] = useState('');
  const [certChecking, setCertChecking] = useState(false);
  const [eligibilityRows, setEligibilityRows] = useState<
    {
      studentUid: string;
      studentName: string;
      eligible: boolean;
      attendancePercentage: number;
      eventDayStatus: string;
      reason: string;
      existingCert?: CertificateRecord;
    }[]
  >([]);

  // Announcements Form
  const [annOpen, setAnnOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<AnnouncementItem | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<AnnouncementItem['priority']>('normal');
  const [annEventId, setAnnEventId] = useState('');

  // Finance Form
  const [finOpen, setFinOpen] = useState(false);
  const [finType, setFinType] = useState<'income' | 'expense'>('expense');
  const [finCat, setFinCat] = useState('Event Logistics');
  const [finAmt, setFinAmt] = useState(250);
  const [finDesc, setFinDesc] = useState('');
  const [finDate, setFinDate] = useState('2026-11-28');
  const [finMethod, setFinMethod] = useState('Bank Transfer');

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Club Overview', group: 'Club Home', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'my_club', label: 'My Club Profile', group: 'Club Home', icon: <Shield className="w-4 h-4" /> },
    ...(can('view_members')
      ? [{ id: 'members', label: 'Members & Roles', group: 'Organization', icon: <Users className="w-4 h-4" />, badge: activeClubMembers.filter((m) => m.membershipStatus === 'active').length }]
      : []),
    ...(can('view_events')
      ? [
          { id: 'events', label: 'Events', group: 'Operations', icon: <Calendar className="w-4 h-4" />, badge: cEvents.length },
          { id: 'sessions', label: 'Practice Sessions', group: 'Operations', icon: <Clock className="w-4 h-4" />, badge: cSessions.length },
          { id: 'registrations', label: 'Registrations & Waitlist', group: 'Operations', icon: <Ticket className="w-4 h-4" />, badge: cWaitlist.length },
        ]
      : []),
    ...(can('generate_qr') || can('scan_student_qr') || can('mark_manual_attendance')
      ? [{ id: 'qr_attendance', label: 'QR Attendance', group: 'Attendance', icon: <QrCode className="w-4 h-4" /> }]
      : []),
    ...(can('view_attendance_records')
      ? [{ id: 'attendance_records', label: 'Attendance Records', group: 'Attendance', icon: <ClipboardCheck className="w-4 h-4" /> }]
      : []),
    ...(can('view_certificates') || can('generate_certificates')
      ? [{ id: 'certificates', label: 'Certificates', group: 'Credentials', icon: <Award className="w-4 h-4" /> }]
      : []),
    { id: 'announcements', label: 'Announcements', group: 'Engagement', icon: <Megaphone className="w-4 h-4" /> },
    ...(can('view_finance')
      ? [{ id: 'finance', label: 'Finance Ledger', group: 'Treasury', icon: <DollarSign className="w-4 h-4" /> }]
      : []),
    ...(can('view_reports')
      ? [{ id: 'reports', label: 'Reports & Feedback', group: 'Insights', icon: <BarChart3 className="w-4 h-4" /> }]
      : []),
    { id: 'notifications', label: 'Notifications', group: 'Workspace', icon: <Bell className="w-4 h-4" />, badge: pendingInvitations.length },
    { id: 'settings', label: 'Profile Settings', group: 'Workspace', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleRunEligibilityCheck = async (targetEventId: string) => {
    setCertEventId(targetEventId);
    if (!targetEventId) return;
    setCertChecking(true);
    try {
      const evSessions = cSessions.filter((s) => s.eventId === targetEventId);
      const evRegs = cRegs.filter((r) => r.eventId === targetEventId && r.status === 'confirmed');
      const policy = institution?.policies || { practiceMinPercent: 75, requireEventDayPresent: true };

      const results = await Promise.all(
        evRegs.map(async (reg) => {
          const stuAttendance = cAttendance.filter(
            (a) => a.eventId === targetEventId && a.userId === reg.userId
          );
          const resp = await fetch('/api/certificates/evaluate-eligibility', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessions: evSessions,
              attendanceRecords: stuAttendance,
              policy,
            }),
          });
          const data = await resp.json();
          const existingCert = cCerts.find(
            (c) => c.eventId === targetEventId && c.userId === reg.userId
          );
          return {
            studentUid: reg.userId,
            studentName: reg.studentName,
            eligible: Boolean(data.eligible),
            attendancePercentage: Number(data.attendancePercentage ?? 0),
            eventDayStatus: String(data.eventDayStatus || 'not_scheduled'),
            reason: String(data.reason || ''),
            existingCert,
          };
        })
      );
      setEligibilityRows(results);
    } catch (err) {
      showToast('Eligibility check failed', 'error', err instanceof Error ? err.message : 'Server error.');
    } finally {
      setCertChecking(false);
    }
  };

  const handleIssueCert = async (row: (typeof eligibilityRows)[number]) => {
    const ev = cEvents.find((e) => e.id === certEventId);
    if (!ev) return;
    const idResp = await fetch('/api/certificates/generate-id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: ev.id, userId: row.studentUid }),
    });
    const { certificateCode } = await idResp.json();
    await issueCertificateRecord({
      certificateCode,
      institution,
      event: ev,
      studentUid: row.studentUid,
      studentName: row.studentName,
      attendancePercentage: row.attendancePercentage,
      actor: profile,
    });
    showToast('Certificate issued', 'success', `${certificateCode} created for ${row.studentName}.`);
    await handleRunEligibilityCheck(ev.id);
  };

  if (!activeClub) {
    return (
      <AppShell
        profile={profile}
        institution={institution}
        activePortal="club"
        availablePortals={availablePortals}
        onSwitchPortal={onSwitchPortal}
        navItems={[{ id: 'overview', label: 'Club Home', icon: <LayoutDashboard className="w-4 h-4" /> }]}
        activeTab="overview"
        onSelectTab={() => {}}
        notifications={notifications}
        pendingInvitations={pendingInvitations}
        onGoPublicHome={onGoPublicHome}
        onLogout={onLogout}
      >
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No Active Club Membership"
          description="Apply to establish a new club from the Student Portal or accept a pending club invitation in Notifications."
          actionLabel="Open Student Portal"
          onAction={() => onSwitchPortal('student')}
        />
      </AppShell>
    );
  }

  const selectedEvent = cEvents.find((e) => e.id === selectedEventId) || null;

  return (
    <AppShell
      profile={profile}
      institution={institution}
      activePortal="club"
      availablePortals={availablePortals}
      onSwitchPortal={onSwitchPortal}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id);
        setSelectedEventId(null);
      }}
      notifications={notifications}
      pendingInvitations={pendingInvitations}
      onGoPublicHome={onGoPublicHome}
      onLogout={onLogout}
    >
      {/* Club Switcher Banner if managing multiple clubs */}
      {managedClubs.length > 1 && (
        <div className="mb-5 cems-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Shield className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />
            <span>
              Active Club Workspace: <strong>{activeClub.name}</strong> ({myMembership?.position || 'Oversight'})
            </span>
          </div>
          <select
            aria-label="Select club workspace"
            value={activeClub.id}
            onChange={(e) => {
              setSelectedClubId(e.target.value);
              setSelectedEventId(null);
            }}
            className="cems-input text-xs py-1 max-w-xs"
          >
            {managedClubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <PageHeader
            title={`${activeClub.name} · Club Operations`}
            subtitle={`Position: ${myMembership?.position || 'Institutional Oversight'} · President: ${activeClub.presidentName}`}
            breadcrumbs={[{ label: 'Club Workspace' }, { label: activeClub.name }]}
            actions={
              can('create_events') ? (
                <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setCreateEventOpen(true)}>
                  Create Event
                </Button>
              ) : undefined
            }
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Club Events', value: cEvents.length, sub: `${cSessions.length} total sessions` },
              { label: 'Confirmed Seats', value: cRegs.filter((r) => r.status === 'confirmed').length, sub: `${cWaitlist.length} waitlisted` },
              { label: 'Verified Check-Ins', value: cAttendance.filter((a) => a.status === 'present').length, sub: `${cCerts.filter((c) => c.status === 'valid').length} certificates` },
              { label: 'Treasury Net', value: `$${financeSummary.net.toFixed(0)}`, sub: `$${financeSummary.income.toFixed(0)} in / $${financeSummary.expense.toFixed(0)} out` },
            ].map((k) => (
              <div key={k.label} className="cems-card p-5 space-y-1">
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{k.label}</p>
                <p className="text-2xl font-bold font-display tabular-nums text-[#1F4A38] dark:text-[#86C4A6]">
                  {k.value}
                </p>
                <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cems-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display">Recent Announcements</h3>
                <Button size="sm" variant="ghost" onClick={() => setActiveTab('announcements')}>
                  Manage
                </Button>
              </div>
              {cAnnouncements.length === 0 ? (
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No announcements posted yet.</p>
              ) : (
                cAnnouncements.slice(0, 3).map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{a.title}</span>
                      <StatusBadge status={a.priority} />
                    </div>
                    <p className="text-[#5C615C] dark:text-[#A1A69F] line-clamp-2">{a.body}</p>
                  </div>
                ))
              )}
            </div>

            <div className="cems-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold font-display">Event Attendance Summary</h3>
                {can('generate_qr') && (
                  <Button size="sm" variant="accent" icon={<QrCode className="w-3.5 h-3.5" />} onClick={() => setActiveTab('qr_attendance')}>
                    Launch QR
                  </Button>
                )}
              </div>
              {cEvents.length > 0 ? (
                <BarMetricChart
                  labels={cEvents.slice(0, 5).map((e) => (e.title.length > 14 ? `${e.title.slice(0, 14)}…` : e.title))}
                  values={cEvents.slice(0, 5).map((e) => e.registeredCount)}
                  datasetLabel="Registered Students"
                />
              ) : (
                <EmptyState
                  icon={<Calendar className="w-5 h-5" />}
                  title="No Events Yet"
                  description="Create your first club event to begin tracking sessions and registrations."
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* MY CLUB PROFILE */}
      {activeTab === 'my_club' && (
        <div className="space-y-6 max-w-3xl">
          <PageHeader
            title="Club Profile & Charter Settings"
            subtitle="Update official club presentation visible across your institution."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'My Club' }]}
            onBack={() => setActiveTab('overview')}
          />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateClubDetails({
                club: activeClub,
                updates: {
                  name: clubNameEdit,
                  description: clubDescEdit,
                  category: clubCatEdit,
                  logoUrl: clubLogoEdit,
                  contactEmail: clubEmailEdit,
                },
              });
              showToast('Club details updated', 'success');
            }}
            className="cems-card p-6 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Club Name</label>
                <input type="text" required disabled={!isPresidentOrHead} value={clubNameEdit} onChange={(e) => setClubNameEdit(e.target.value)} className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select disabled={!isPresidentOrHead} value={clubCatEdit} onChange={(e) => setClubCatEdit(e.target.value)} className="cems-input">
                  {CLUB_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Contact Email</label>
                <input type="email" disabled={!isPresidentOrHead} value={clubEmailEdit} onChange={(e) => setClubEmailEdit(e.target.value)} placeholder="club@campus.edu" className="cems-input" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Logo URL</label>
                <input type="text" disabled={!isPresidentOrHead} value={clubLogoEdit} onChange={(e) => setClubLogoEdit(e.target.value)} className="cems-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea rows={4} required disabled={!isPresidentOrHead} value={clubDescEdit} onChange={(e) => setClubDescEdit(e.target.value)} className="cems-input" />
              </div>
            </div>
            {isPresidentOrHead && <Button type="submit">Save Club Profile</Button>}
          </form>
        </div>
      )}

      {/* MEMBERS & DYNAMIC 30-PERMISSION ROLES */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          <PageHeader
            title="Club Members, Custom Positions & Permissions Matrix"
            subtitle="Invite registered institution members, create custom titles, and assign granular permissions across 30 operational capabilities."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Members & Roles' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              can('add_members') ? (
                <Button
                  size="sm"
                  icon={<UserPlus className="w-4 h-4" />}
                  onClick={() => {
                    setInviteUserUid(institutionUsers[0]?.uid || '');
                    setInviteOpen(true);
                  }}
                >
                  Invite Club Member
                </Button>
              ) : undefined
            }
          />

          {/* Custom Position Creator */}
          {isPresidentOrHead && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await addCustomClubPosition(activeClub, newCustomPosition);
                  setNewCustomPosition('');
                  showToast('Custom club position added', 'success');
                } catch (err) {
                  showToast('Position error', 'error', err instanceof Error ? err.message : 'Unable to add.');
                }
              }}
              className="cems-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label className="block text-xs font-medium mb-1">Add Custom Club Position</label>
                <input
                  type="text"
                  value={newCustomPosition}
                  onChange={(e) => setNewCustomPosition(e.target.value)}
                  placeholder="e.g. Sponsorship Lead, Design Coordinator"
                  className="cems-input"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary" icon={<Plus className="w-4 h-4" />}>
                Add Position
              </Button>
            </form>
          )}

          <DataTable
            data={activeClubMembers}
            keyExtractor={(m) => m.id}
            searchPlaceholder="Search club members..."
            searchText={(m) => `${m.userName} ${m.position} ${m.membershipStatus}`}
            columns={[
              {
                key: 'user',
                header: 'Member',
                render: (m) => (
                  <div>
                    <p className="font-semibold text-xs">{m.userName}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] font-mono">
                      {m.userStudentId || 'ID N/A'} · {m.userDepartment || 'Campus'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'position',
                header: 'Position',
                render: (m) => <span className="font-semibold text-xs">{m.position}</span>,
              },
              {
                key: 'permsCount',
                header: 'Permissions',
                render: (m) => {
                  const granted = Object.values(m.permissions || {}).filter(Boolean).length;
                  return <span className="font-mono text-xs tabular-nums">{granted} / 30 enabled</span>;
                },
              },
              {
                key: 'status',
                header: 'Status',
                render: (m) => <StatusBadge status={m.membershipStatus} />,
              },
              {
                key: 'actions',
                header: 'Manage',
                render: (m) => (
                  <div className="flex flex-wrap gap-1.5">
                    {can('assign_roles') && m.membershipStatus !== 'removed' && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Shield className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setEditMemberTarget(m);
                          setEditMemberPos(m.position);
                          setEditMemberPerms({ ...m.permissions });
                          setEditMemberResp(m.assignedResponsibilities || '');
                        }}
                      >
                        Permissions
                      </Button>
                    )}
                    {can('remove_members') &&
                      m.userId !== activeClub.presidentUid &&
                      m.membershipStatus === 'active' && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Remove ${m.userName}?`,
                              description: 'Their club permissions will be revoked immediately.',
                              confirmLabel: 'Remove Member',
                              variant: 'danger',
                              requireReason: false,
                              onConfirm: async () => {
                                await removeClubMember({
                                  club: activeClub,
                                  member: m,
                                  allClubMembers: activeClubMembers,
                                  actor: profile,
                                });
                                showToast('Member removed', 'info');
                              },
                            })
                          }
                        >
                          Remove
                        </Button>
                      )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* EVENTS + DRILL-DOWN */}
      {activeTab === 'events' && !selectedEvent && (
        <div className="space-y-6">
          <PageHeader
            title={`${activeClub.name} · Events`}
            subtitle="Create drafts, submit for Institution Head approval, or open registration."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Events' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              can('create_events') ? (
                <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setCreateEventOpen(true)}>
                  Create Event
                </Button>
              ) : undefined
            }
          />
          <DataTable
            data={cEvents}
            keyExtractor={(e) => e.id}
            searchPlaceholder="Search club events..."
            searchText={(e) => `${e.title} ${e.venue} ${e.status}`}
            columns={[
              {
                key: 'title',
                header: 'Event',
                render: (e) => (
                  <div>
                    <p className="font-semibold text-xs">{e.title}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{e.venue} · {e.startDate}</p>
                  </div>
                ),
              },
              {
                key: 'seats',
                header: 'Seats',
                align: 'right',
                render: (e) => <span className="font-mono text-xs">{e.registeredCount}/{e.maxParticipants}</span>,
              },
              { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
              {
                key: 'actions',
                header: 'Actions',
                render: (e) => (
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" icon={<Eye className="w-3.5 h-3.5" />} onClick={() => setSelectedEventId(e.id)}>
                      Manage
                    </Button>
                    {e.status === 'draft' && can('delete_draft_events') && (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={async () => {
                          await deleteDraftEvent(e);
                          showToast('Draft deleted', 'info');
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {activeTab === 'events' && selectedEvent && (
        <div className="space-y-6">
          <PageHeader
            title={selectedEvent.title}
            subtitle={`${selectedEvent.venue} · ${selectedEvent.startDate} (${selectedEvent.startTime}–${selectedEvent.endTime})`}
            breadcrumbs={[
              { label: 'Club Workspace', onClick: () => { setActiveTab('overview'); setSelectedEventId(null); } },
              { label: 'Events', onClick: () => setSelectedEventId(null) },
              { label: selectedEvent.title },
            ]}
            onBack={() => setSelectedEventId(null)}
            backLabel="Back to Events"
            actions={
              <div className="flex flex-wrap gap-2">
                {can('publish_events') && selectedEvent.status === 'draft' && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      const next = institution?.policies?.requireEventApproval ? 'pending_approval' : 'registration_open';
                      await updateEventStatus({ event: selectedEvent, status: next, actor: profile });
                      showToast('Event updated', 'success');
                    }}
                  >
                    {institution?.policies?.requireEventApproval ? 'Submit for Head Approval' : 'Open Registration'}
                  </Button>
                )}
                {can('publish_events') && selectedEvent.status === 'registration_open' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await updateEventStatus({ event: selectedEvent, status: 'ongoing', actor: profile });
                      showToast('Event marked Ongoing', 'success');
                    }}
                  >
                    Start Event
                  </Button>
                )}
                {can('publish_events') && (selectedEvent.status === 'ongoing' || selectedEvent.status === 'registration_open') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await updateEventStatus({ event: selectedEvent, status: 'completed', actor: profile });
                      showToast('Event marked Completed', 'success');
                    }}
                  >
                    Mark Completed
                  </Button>
                )}
                {can('create_events') && (
                  <Button
                    size="sm"
                    icon={<Plus className="w-4 h-4" />}
                    onClick={() => {
                      setSessEventId(selectedEvent.id);
                      setSessLoc(selectedEvent.venue);
                      setSessionModalOpen(true);
                    }}
                  >
                    Add Session
                  </Button>
                )}
              </div>
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cems-card p-5 space-y-3">
              <h3 className="text-sm font-bold font-display">Practice &amp; Event Day Sessions</h3>
              {cSessions.filter((s) => s.eventId === selectedEvent.id).length === 0 ? (
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No sessions added yet.</p>
              ) : (
                cSessions
                  .filter((s) => s.eventId === selectedEvent.id)
                  .map((s) => (
                    <div key={s.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold">{s.title}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
                          {s.sessionType.replace('_', ' ')} · {s.sessionDate} ({s.startTime}–{s.endTime})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={s.status} />
                        {s.status === 'scheduled' && (
                          <Button size="sm" variant="outline" onClick={() => updateSessionStatus(s, 'active')}>
                            Activate
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="cems-card p-5 space-y-3">
              <h3 className="text-sm font-bold font-display">
                FIFO Waitlist ({cWaitlist.filter((w) => w.eventId === selectedEvent.id).length})
              </h3>
              {cWaitlist.filter((w) => w.eventId === selectedEvent.id).length === 0 ? (
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No students currently waitlisted.</p>
              ) : (
                cWaitlist
                  .filter((w) => w.eventId === selectedEvent.id)
                  .sort((a, b) => a.queueOrder - b.queueOrder)
                  .map((w, idx) => (
                    <div key={w.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold">#{idx + 1} · {w.studentName}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{w.studentId || 'Student'}</p>
                      </div>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await promoteNextWaitlistedStudent({ event: selectedEvent, waitlistEntry: w, actor: profile });
                          showToast('Promoted from waitlist', 'success');
                        }}
                      >
                        Promote Seat
                      </Button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRACTICE SESSIONS */}
      {activeTab === 'sessions' && (
        <div className="space-y-6">
          <PageHeader
            title="Practice & Event Day Sessions"
            subtitle="Schedule mandatory practice labs and Event Day sessions used for certificate eligibility."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Practice Sessions' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              can('create_events') && cEvents.length > 0 ? (
                <Button
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setSessEventId(cEvents[0].id);
                    setSessLoc(cEvents[0].venue);
                    setSessionModalOpen(true);
                  }}
                >
                  New Session
                </Button>
              ) : undefined
            }
          />
          <DataTable
            data={cSessions}
            keyExtractor={(s) => s.id}
            searchPlaceholder="Search sessions..."
            searchText={(s) => `${s.title} ${s.location} ${s.sessionType}`}
            columns={[
              {
                key: 'title',
                header: 'Session',
                render: (s) => (
                  <div>
                    <p className="font-semibold text-xs">{s.title}</p>
                    <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{s.location} · {s.sessionDate} ({s.startTime}–{s.endTime})</p>
                  </div>
                ),
              },
              { key: 'type', header: 'Type', render: (s) => <StatusBadge status={s.sessionType === 'event_day' ? 'ongoing' : 'scheduled'} label={s.sessionType.replace('_', ' ')} /> },
              { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
              {
                key: 'actions',
                header: 'Controls',
                render: (s) => (
                  <div className="flex gap-1.5">
                    {s.status !== 'active' && s.status !== 'cancelled' && (
                      <Button size="sm" variant="outline" onClick={() => updateSessionStatus(s, 'active')}>Activate</Button>
                    )}
                    {s.status === 'active' && (
                      <Button size="sm" variant="secondary" onClick={() => updateSessionStatus(s, 'completed')}>Complete</Button>
                    )}
                    {s.status !== 'cancelled' && (
                      <Button size="sm" variant="danger" onClick={() => updateSessionStatus(s, 'cancelled')}>Cancel</Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* REGISTRATIONS & WAITLIST */}
      {activeTab === 'registrations' && (
        <div className="space-y-6">
          <PageHeader
            title="Registrations & FIFO Waitlist"
            subtitle="Inspect confirmed student passes and promote waitlisted students when seats open."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Registrations' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              <Button
                size="sm"
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  exportRowsToCsv(
                    `${activeClub.name}-registrations.csv`,
                    ['Event', 'Student', 'Student ID', 'Seat #', 'Pass Code', 'Status'],
                    cRegs.map((r) => [r.eventTitle, r.studentName, r.studentId || '', r.seatNumber, r.passCode, r.status])
                  )
                }
              >
                Export CSV
              </Button>
            }
          />
          <DataTable
            data={cRegs}
            keyExtractor={(r) => r.id}
            searchPlaceholder="Search registered students or pass codes..."
            searchText={(r) => `${r.studentName} ${r.eventTitle} ${r.passCode}`}
            columns={[
              { key: 'student', header: 'Student', render: (r) => <div><p className="font-semibold text-xs">{r.studentName}</p><p className="text-[11px] font-mono text-[#5C615C]">{r.studentId || 'N/A'}</p></div> },
              { key: 'event', header: 'Event', render: (r) => <span className="text-xs">{r.eventTitle}</span> },
              { key: 'pass', header: 'Seat / Pass', render: (r) => <span className="font-mono text-xs">#{r.seatNumber} · {r.passCode}</span> },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </div>
      )}

      {/* DUAL QR ATTENDANCE HUB */}
      {activeTab === 'qr_attendance' && (
        <div className="space-y-6">
          <PageHeader
            title="Dual QR Attendance & Manual Audit"
            subtitle="Use Method A (10s rotating QR broadcast), Method B (scan each student's personal QR pass), or log an audited manual entry."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'QR Attendance' }]}
            onBack={() => setActiveTab('overview')}
          />

          <div className="flex flex-wrap gap-2">
            {can('generate_qr') && (
              <Button size="sm" variant={qrModeTab === 'method_a' ? 'primary' : 'outline'} onClick={() => setQrModeTab('method_a')}>
                Method A · 10s Rotating QR
              </Button>
            )}
            {can('scan_student_qr') && (
              <Button size="sm" variant={qrModeTab === 'method_b' ? 'primary' : 'outline'} onClick={() => setQrModeTab('method_b')}>
                Method B · Scan Student QR Pass
              </Button>
            )}
            {can('mark_manual_attendance') && (
              <Button size="sm" variant={qrModeTab === 'manual' ? 'primary' : 'outline'} onClick={() => setQrModeTab('manual')}>
                Manual Audit Entry
              </Button>
            )}
          </div>

          {qrModeTab === 'method_a' && can('generate_qr') && (
            <QrAttendanceGenerator events={cEvents} sessions={cSessions} attendance={cAttendance} />
          )}

          {qrModeTab === 'method_b' && can('scan_student_qr') && (
            <ClubStudentQrScanner organizer={profile} events={cEvents} sessions={cSessions} registrations={cRegs} />
          )}

          {qrModeTab === 'manual' && can('mark_manual_attendance') && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const sess = cSessions.find((s) => s.id === manualSessId);
                const stu = institutionUsers.find((u) => u.uid === manualStudentUid);
                if (!sess || !stu) return;
                await recordAttendance({
                  session: sess,
                  studentUid: stu.uid,
                  studentName: stu.fullName,
                  studentId: stu.studentId,
                  status: manualStatus,
                  verificationMethod: 'manual',
                  flagReason: manualReason || 'Manual organizer marking',
                  actor: profile,
                });
                setManualReason('');
                showToast('Manual attendance recorded', 'success');
              }}
              className="cems-card p-6 space-y-4 max-w-2xl"
            >
              <h3 className="text-base font-bold font-display">Manual Attendance Marking (Audit Logged)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Session</label>
                  <select required value={manualSessId} onChange={(e) => setManualSessId(e.target.value)} className="cems-input">
                    <option value="">Select session...</option>
                    {cSessions.map((s) => (
                      <option key={s.id} value={s.id}>{s.title} ({s.sessionDate})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Student</label>
                  <select required value={manualStudentUid} onChange={(e) => setManualStudentUid(e.target.value)} className="cems-input">
                    <option value="">Select student...</option>
                    {institutionUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>{u.fullName} ({u.studentId || u.role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select value={manualStatus} onChange={(e) => setManualStatus(e.target.value as 'present' | 'absent')} className="cems-input">
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Audit Reason</label>
                  <input type="text" required value={manualReason} onChange={(e) => setManualReason(e.target.value)} placeholder="Device battery failure verified at gate" className="cems-input" />
                </div>
              </div>
              <Button type="submit">Commit Audited Attendance</Button>
            </form>
          )}
        </div>
      )}

      {/* ATTENDANCE RECORDS */}
      {activeTab === 'attendance_records' && (
        <div className="space-y-6">
          <PageHeader
            title="Club Attendance Ledger"
            subtitle="Inspect all Rotating QR, Student Pass, and Manual check-in records."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Attendance Records' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              <Button
                size="sm"
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  exportRowsToCsv(
                    `${activeClub.name}-attendance.csv`,
                    ['Student', 'Session', 'Type', 'Method', 'Status', 'Flag Reason'],
                    cAttendance.map((a) => [a.studentName, a.sessionTitle, a.sessionType, a.verificationMethod, a.status, a.flagReason || ''])
                  )
                }
              >
                Export CSV
              </Button>
            }
          />
          <DataTable
            data={cAttendance}
            keyExtractor={(a) => a.id}
            searchPlaceholder="Search student, session, or method..."
            searchText={(a) => `${a.studentName} ${a.sessionTitle} ${a.status} ${a.verificationMethod}`}
            columns={[
              { key: 'student', header: 'Student', render: (a) => <span className="font-semibold text-xs">{a.studentName}</span> },
              { key: 'session', header: 'Session', render: (a) => <span className="text-xs">{a.sessionTitle}</span> },
              { key: 'method', header: 'Method', render: (a) => <span className="text-xs capitalize">{a.verificationMethod.replace(/_/g, ' ')}</span> },
              { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
              {
                key: 'review',
                header: 'Audit',
                render: (a) =>
                  can('edit_attendance_audit') && (a.status === 'flagged' || a.status === 'pending_review') ? (
                    <div className="flex gap-1.5">
                      <Button size="sm" onClick={() => reviewFlaggedAttendance({ record: a, newStatus: 'present', reviewNote: 'Verified by Club Officer', actor: profile })}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => reviewFlaggedAttendance({ record: a, newStatus: 'absent', reviewNote: 'Rejected', actor: profile })}>
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-[#5C615C]">{a.flagReason || 'Logged'}</span>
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
            title="Certificate Eligibility & Issuance"
            subtitle={`Institutional policy: >= ${institution?.policies?.practiceMinPercent ?? 75}% Practice Attendance ${institution?.policies?.requireEventDayPresent ? '+ Event Day Present' : ''}.`}
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Certificates' }]}
            onBack={() => setActiveTab('overview')}
          />

          <div className="cems-card p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium mb-1">Evaluate Attendance Eligibility by Event</label>
              <select value={certEventId} onChange={(e) => handleRunEligibilityCheck(e.target.value)} className="cems-input">
                <option value="">Choose an event to audit registered participants...</option>
                {cEvents.map((e) => (
                  <option key={e.id} value={e.id}>{e.title}</option>
                ))}
              </select>
            </div>
            {certEventId && (
              <Button size="sm" variant="outline" loading={certChecking} icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => handleRunEligibilityCheck(certEventId)}>
                Recalculate
              </Button>
            )}
          </div>

          {eligibilityRows.length > 0 && (
            <DataTable
              data={eligibilityRows}
              keyExtractor={(r) => r.studentUid}
              columns={[
                { key: 'name', header: 'Participant', render: (r) => <span className="font-semibold text-xs">{r.studentName}</span> },
                { key: 'pct', header: 'Practice %', align: 'right', render: (r) => <span className="font-mono text-xs">{r.attendancePercentage}%</span> },
                { key: 'evDay', header: 'Event Day', render: (r) => <StatusBadge status={r.eventDayStatus} /> },
                { key: 'elig', header: 'Eligibility', render: (r) => <span className="text-xs">{r.eligible ? 'Eligible' : r.reason}</span> },
                {
                  key: 'action',
                  header: 'Credential',
                  render: (r) =>
                    r.existingCert ? (
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge status={r.existingCert.status} label={r.existingCert.certificateCode} />
                        <Button size="sm" variant="outline" icon={<Download className="w-3.5 h-3.5" />} onClick={() => downloadCertificatePdf(r.existingCert!)}>
                          PDF
                        </Button>
                        {can('reissue_certificates') && (
                          <Button size="sm" variant="secondary" onClick={() => reissueCertificate({ certificate: r.existingCert!, actor: profile }).then(() => handleRunEligibilityCheck(certEventId))}>
                            Reissue
                          </Button>
                        )}
                        {can('revoke_certificates') && r.existingCert.status === 'valid' && (
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<XCircle className="w-3.5 h-3.5" />}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `Revoke ${r.existingCert!.certificateCode}?`,
                                description: 'Provide revocation reason.',
                                confirmLabel: 'Revoke',
                                variant: 'danger',
                                requireReason: true,
                                onConfirm: async (reason) => {
                                  await revokeCertificate({ certificate: r.existingCert!, reason: reason || 'Revoked', actor: profile });
                                  await handleRunEligibilityCheck(certEventId);
                                },
                              })
                            }
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    ) : can('generate_certificates') && r.eligible ? (
                      <Button size="sm" icon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => handleIssueCert(r)}>
                        Issue Certificate
                      </Button>
                    ) : (
                      <span className="text-xs text-[#5C615C]">Not Eligible</span>
                    ),
                },
              ]}
            />
          )}
        </div>
      )}

      {/* ANNOUNCEMENTS */}
      {activeTab === 'announcements' && (
        <div className="space-y-6">
          <PageHeader
            title="Club Announcements & Schedule Alerts"
            subtitle="Broadcast important updates directly to registered students."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Announcements' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              can('create_announcements') ? (
                <Button
                  size="sm"
                  icon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setEditingAnn(null);
                    setAnnTitle('');
                    setAnnBody('');
                    setAnnPriority('normal');
                    setAnnOpen(true);
                  }}
                >
                  New Announcement
                </Button>
              ) : undefined
            }
          />
          {cAnnouncements.length === 0 ? (
            <EmptyState icon={<Megaphone className="w-5 h-5" />} title="No Announcements" description="Post schedule alerts or venue updates for your members and event participants." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cAnnouncements.map((a) => (
                <div key={a.id} className="cems-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold font-display">{a.title}</h3>
                      <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
                        By {a.createdByName} {a.eventTitle ? `· ${a.eventTitle}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={a.priority} />
                  </div>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">{a.body}</p>
                  <div className="flex gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                    {can('edit_announcements') && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Edit3 className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setEditingAnn(a);
                          setAnnTitle(a.title);
                          setAnnBody(a.body);
                          setAnnPriority(a.priority);
                          setAnnOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                    )}
                    {can('delete_announcements') && (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => deleteAnnouncement(a.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FINANCE LEDGER */}
      {activeTab === 'finance' && (
        <div className="space-y-6">
          <PageHeader
            title="Club Finance & Append-Only Ledger"
            subtitle={`Income: $${financeSummary.income.toFixed(2)} · Expenses: $${financeSummary.expense.toFixed(2)} · Net Balance: $${financeSummary.net.toFixed(2)}`}
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Finance' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              <div className="flex gap-2">
                {can('export_finance_reports') && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<Download className="w-4 h-4" />}
                    onClick={() =>
                      exportRowsToCsv(
                        `${activeClub.name}-finance.csv`,
                        ['Date', 'Type', 'Category', 'Amount', 'Description', 'Method'],
                        cFinance.map((f) => [f.transactionDate, f.type, f.category, f.amount, f.description, f.paymentMethod])
                      )
                    }
                  >
                    Export CSV
                  </Button>
                )}
                {(can('add_income') || can('add_expenses')) && (
                  <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setFinOpen(true)}>
                    Add Ledger Entry
                  </Button>
                )}
              </div>
            }
          />
          <DataTable
            data={cFinance}
            keyExtractor={(f) => f.id}
            searchPlaceholder="Search transactions..."
            searchText={(f) => `${f.category} ${f.description} ${f.type}`}
            columns={[
              { key: 'date', header: 'Date', render: (f) => <span className="font-mono text-xs">{f.transactionDate}</span> },
              { key: 'type', header: 'Type', render: (f) => <StatusBadge status={f.type === 'income' ? 'approved' : 'flagged'} label={f.type} /> },
              { key: 'cat', header: 'Category & Note', render: (f) => <div className="text-xs"><p className="font-semibold">{f.category}</p><p className="text-[11px] text-[#5C615C]">{f.description}</p></div> },
              { key: 'amount', header: 'Amount', align: 'right', render: (f) => <span className="font-mono font-bold text-xs">${f.amount.toFixed(2)}</span> },
            ]}
          />
        </div>
      )}

      {/* REPORTS & FEEDBACK */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <PageHeader
            title="Participation Reports & Student Feedback"
            subtitle="Inspect event ratings and export participation reports."
            breadcrumbs={[{ label: 'Club Workspace', onClick: () => setActiveTab('overview') }, { label: 'Reports' }]}
            onBack={() => setActiveTab('overview')}
          />
          <DataTable
            data={cFeedback}
            keyExtractor={(f) => f.id}
            columns={[
              { key: 'student', header: 'Student', render: (f) => <span className="font-semibold text-xs">{f.studentName}</span> },
              { key: 'ratings', header: 'Overall / Org / Quality', render: (f) => <span className="font-mono text-xs">{f.overallRating}/5 · {f.organizationRating}/5 · {f.qualityRating}/5</span> },
              { key: 'comment', header: 'Feedback', render: (f) => <span className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{f.writtenFeedback}</span> },
            ]}
          />
        </div>
      )}

      {activeTab === 'notifications' && (
        <NotificationsView notifications={notifications} pendingInvitations={pendingInvitations} clubs={managedClubs} />
      )}
      {activeTab === 'settings' && <ProfileSettingsView />}

      {/* Invite Club Member Modal with 30-Permission Matrix */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Institutional Member to Club"
        subtitle="Select a registered member, choose their club position, and delegate exact permissions."
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const target = institutionUsers.find((u) => u.uid === inviteUserUid);
            if (!target) return;
            await inviteClubMember({
              club: activeClub,
              targetUser: target,
              position: invitePosition,
              permissions: invitePerms,
              responsibilities: inviteResp,
              authorizedUids: authorizedClubUids,
              actor: profile,
              activateImmediately: activateNow,
            });
            showToast(activateNow ? 'Member added' : 'Invitation sent', 'success');
            setInviteOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Registered Institution Member</label>
              <select required value={inviteUserUid} onChange={(e) => setInviteUserUid(e.target.value)} className="cems-input">
                {institutionUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.studentId || u.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Club Position</label>
              <select
                value={invitePosition}
                onChange={(e) => {
                  setInvitePosition(e.target.value);
                  setInvitePerms(defaultPermissionsForPosition(e.target.value));
                }}
                className="cems-input"
              >
                {allPositionOptions.map((pos) => (
                  <option key={pos} value={pos}>{pos}</option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            value={inviteResp}
            onChange={(e) => setInviteResp(e.target.value)}
            placeholder="Assigned responsibilities (optional)"
            className="cems-input"
          />

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={activateNow} onChange={(e) => setActivateNow(e.target.checked)} className="accent-[#1F4A38] w-4 h-4" />
            <span>Activate immediately (otherwise sends an invitation they accept in Notifications)</span>
          </label>

          <div className="space-y-3 max-h-60 overflow-y-auto p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A]">
            {PERMISSION_GROUPS.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1F4A38] dark:text-[#86C4A6]">
                  {grp.group}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {grp.items.map((item) => (
                    <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={invitePerms[item.key]}
                        onChange={(e) => setInvitePerms((p) => ({ ...p, [item.key]: e.target.checked }))}
                        className="accent-[#1F4A38] w-3.5 h-3.5"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              icon={<Copy className="w-3.5 h-3.5" />}
              onClick={() => {
                navigator.clipboard?.writeText(`${window.location.origin}/?club=${activeClub.id}`);
                showToast('Invite reference link copied', 'info');
              }}
            >
              Copy Club Link
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button type="submit">{activateNow ? 'Add Member' : 'Send Invitation'}</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Existing Member Permissions Modal */}
      <Modal
        open={Boolean(editMemberTarget)}
        onClose={() => setEditMemberTarget(null)}
        title={`Edit Role & Permissions · ${editMemberTarget?.userName || ''}`}
        maxWidthClass="max-w-2xl"
      >
        {editMemberTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateClubMemberPermissions({
                  club: activeClub,
                  member: editMemberTarget,
                  allClubMembers: activeClubMembers,
                  position: editMemberPos,
                  permissions: editMemberPerms,
                  responsibilities: editMemberResp,
                  actor: profile,
                });
                showToast('Member permissions updated', 'success');
                setEditMemberTarget(null);
              } catch (err) {
                showToast('Update blocked', 'error', err instanceof Error ? err.message : 'Unable to update.');
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Position Title</label>
                <select
                  value={editMemberPos}
                  onChange={(e) => {
                    setEditMemberPos(e.target.value);
                    setEditMemberPerms(defaultPermissionsForPosition(e.target.value));
                  }}
                  className="cems-input"
                >
                  {allPositionOptions.map((pos) => (
                    <option key={pos} value={pos}>{pos}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Responsibilities</label>
                <input type="text" value={editMemberResp} onChange={(e) => setEditMemberResp(e.target.value)} className="cems-input" />
              </div>
            </div>

            <div className="space-y-3 max-h-60 overflow-y-auto p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A]">
              {PERMISSION_GROUPS.map((grp) => (
                <div key={grp.group} className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1F4A38] dark:text-[#86C4A6]">{grp.group}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {grp.items.map((item) => (
                      <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editMemberPerms[item.key]}
                          onChange={(e) => setEditMemberPerms((p) => ({ ...p, [item.key]: e.target.checked }))}
                          className="accent-[#1F4A38] w-3.5 h-3.5"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditMemberTarget(null)}>Cancel</Button>
              <Button type="submit">Save Permissions</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Create Event Modal */}
      <Modal open={createEventOpen} onClose={() => setCreateEventOpen(false)} title="Create Club Event" maxWidthClass="max-w-2xl">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const initialStatus = institution?.policies?.requireEventApproval ? 'pending_approval' : 'registration_open';
            await createEvent({
              club: activeClub,
              title: evTitle,
              description: evDesc,
              bannerUrl: evBanner,
              category: evCategory,
              venue: evVenue,
              startDate: evStartDate,
              endDate: evEndDate,
              registrationDeadline: evDeadline,
              maxParticipants: evMaxSeats,
              eventType: evType,
              instructions: evInstructions,
              initialStatus,
              authorizedUids: authorizedClubUids,
              actor: profile,
            });
            showToast('Event created', 'success', initialStatus === 'pending_approval' ? 'Submitted for Institution Head approval.' : 'Registration is now open.');
            setCreateEventOpen(false);
            setEvTitle('');
            setEvDesc('');
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Event Title</label>
              <input type="text" required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Venue</label>
              <input type="text" required value={evVenue} onChange={(e) => setEvVenue(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Max Capacity</label>
              <input type="number" min={1} required value={evMaxSeats} onChange={(e) => setEvMaxSeats(Number(e.target.value))} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select value={evCategory} onChange={(e) => setEvCategory(e.target.value)} className="cems-input">
                {CLUB_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Event Format</label>
              <input type="text" required value={evType} onChange={(e) => setEvType(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Date</label>
              <input type="date" required value={evStartDate} onChange={(e) => setEvStartDate(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Date</label>
              <input type="date" required value={evEndDate} onChange={(e) => setEvEndDate(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Registration Deadline</label>
              <input type="date" required value={evDeadline} onChange={(e) => setEvDeadline(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Banner Image Path / URL</label>
              <input type="text" value={evBanner} onChange={(e) => setEvBanner(e.target.value)} className="cems-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea rows={3} required value={evDesc} onChange={(e) => setEvDesc(e.target.value)} className="cems-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Instructions &amp; Eligibility Rules</label>
              <input type="text" value={evInstructions} onChange={(e) => setEvInstructions(e.target.value)} className="cems-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateEventOpen(false)}>Cancel</Button>
            <Button type="submit">Save &amp; Submit Event</Button>
          </div>
        </form>
      </Modal>

      {/* Create Session Modal */}
      <Modal open={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Create Practice / Event Day Session">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const targetEv = cEvents.find((ev) => ev.id === sessEventId);
            if (!targetEv) return;
            await createPracticeSession({
              event: targetEv,
              title: sessTitle,
              sessionDate: sessDate,
              startTime: sessStart,
              endTime: sessEnd,
              location: sessLoc || targetEv.venue,
              gpsLat: 0,
              gpsLng: 0,
              allowedRadiusMeters: 200,
              sessionType: sessType,
              actor: profile,
            });
            showToast('Session scheduled', 'success');
            setSessionModalOpen(false);
            setSessTitle('');
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Event</label>
            <select required value={sessEventId} onChange={(e) => setSessEventId(e.target.value)} className="cems-input">
              {cEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Session Title</label>
            <input type="text" required value={sessTitle} onChange={(e) => setSessTitle(e.target.value)} placeholder="Practice Lab 1" className="cems-input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <select value={sessType} onChange={(e) => setSessType(e.target.value as 'practice' | 'event_day')} className="cems-input">
                <option value="practice">Practice Session</option>
                <option value="event_day">Event Day</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <input type="date" required value={sessDate} onChange={(e) => setSessDate(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Time</label>
              <input type="time" required value={sessStart} onChange={(e) => setSessStart(e.target.value)} className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Time</label>
              <input type="time" required value={sessEnd} onChange={(e) => setSessEnd(e.target.value)} className="cems-input" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Room / Location</label>
            <input type="text" required value={sessLoc} onChange={(e) => setSessLoc(e.target.value)} className="cems-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSessionModalOpen(false)}>Cancel</Button>
            <Button type="submit">Schedule Session</Button>
          </div>
        </form>
      </Modal>

      {/* Announcement Modal */}
      <Modal open={annOpen} onClose={() => setAnnOpen(false)} title={editingAnn ? 'Edit Announcement' : 'Publish Club Announcement'}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (editingAnn) {
              await updateAnnouncement({ announcement: editingAnn, title: annTitle, body: annBody, priority: annPriority });
              showToast('Announcement updated', 'success');
            } else {
              const targetEv = cEvents.find((ev) => ev.id === annEventId);
              const recipients = targetEv
                ? cRegs.filter((r) => r.eventId === targetEv.id && r.status === 'confirmed').map((r) => r.userId)
                : cRegs.filter((r) => r.status === 'confirmed').map((r) => r.userId);
              await publishAnnouncement({
                club: activeClub,
                event: targetEv,
                title: annTitle,
                body: annBody,
                priority: annPriority,
                authorizedUids: authorizedClubUids,
                recipientUids: recipients,
                actor: profile,
              });
              showToast('Announcement published', 'success');
            }
            setAnnOpen(false);
          }}
          className="space-y-4"
        >
          <input type="text" required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement headline" className="cems-input" />
          <div className="grid grid-cols-2 gap-3">
            <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as AnnouncementItem['priority'])} className="cems-input">
              <option value="normal">Normal Notice</option>
              <option value="schedule_update">Schedule Update</option>
              <option value="urgent">Urgent Alert</option>
            </select>
            {!editingAnn && (
              <select value={annEventId} onChange={(e) => setAnnEventId(e.target.value)} className="cems-input">
                <option value="">All Club Participants</option>
                {cEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.title}</option>
                ))}
              </select>
            )}
          </div>
          <textarea rows={4} required value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Message body..." className="cems-input" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAnnOpen(false)}>Cancel</Button>
            <Button type="submit">{editingAnn ? 'Save Changes' : 'Publish & Notify'}</Button>
          </div>
        </form>
      </Modal>

      {/* Finance Entry Modal */}
      <Modal open={finOpen} onClose={() => setFinOpen(false)} title="Record Club Financial Entry">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await addClubFinanceEntry({
              club: activeClub,
              type: finType,
              category: finCat,
              amount: finAmt,
              description: finDesc,
              transactionDate: finDate,
              paymentMethod: finMethod,
              authorizedUids: authorizedClubUids,
              actor: profile,
            });
            showToast('Financial transaction logged', 'success');
            setFinOpen(false);
            setFinDesc('');
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <select value={finType} onChange={(e) => setFinType(e.target.value as 'income' | 'expense')} className="cems-input">
              {can('add_income') && <option value="income">Income</option>}
              {can('add_expenses') && <option value="expense">Expense</option>}
            </select>
            <input type="number" step="0.01" min={0.01} required value={finAmt} onChange={(e) => setFinAmt(Number(e.target.value))} className="cems-input" />
            <input type="text" required value={finCat} onChange={(e) => setFinCat(e.target.value)} placeholder="Category" className="cems-input" />
            <input type="date" required value={finDate} onChange={(e) => setFinDate(e.target.value)} className="cems-input" />
          </div>
          <input type="text" required value={finMethod} onChange={(e) => setFinMethod(e.target.value)} placeholder="Payment Method" className="cems-input" />
          <textarea rows={3} required value={finDesc} onChange={(e) => setFinDesc(e.target.value)} placeholder="Transaction description & receipt reference..." className="cems-input" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFinOpen(false)}>Cancel</Button>
            <Button type="submit">Commit Ledger Entry</Button>
          </div>
        </form>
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
