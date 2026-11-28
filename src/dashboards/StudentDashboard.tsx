import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  Home,
  MapPin,
  Megaphone,
  MessageSquarePlus,
  PlusCircle,
  QrCode,
  ScanLine,
  Settings,
  Ticket,
  Users,
} from 'lucide-react';
import {
  AnnouncementItem,
  AttendanceRecord,
  CampusEvent,
  CertificateRecord,
  CLUB_CATEGORIES,
  Club,
  ClubApplication,
  ClubMember,
  EventFeedback,
  EventRegistration,
  EventWaitlistEntry,
  Institution,
  NotificationItem,
  PracticeSession,
  UserProfile,
} from '../types';
import {
  cancelEventRegistration,
  leaveEventWaitlist,
  registerForEvent,
  resubmitClubApplication,
  submitClubApplication,
  submitEventFeedback,
} from '../services/firestoreService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadCertificatePdf } from '../utils/pdfCertificate';
import { AppShell, NavItem, WorkspacePortal } from '../components/layout/AppShell';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { MediaFrame } from '../components/ui/MediaFrame';
import { QrAttendanceScanner } from '../components/qr/QrAttendanceScanner';
import { StudentPersonalQrPass } from '../components/qr/StudentPersonalQrPass';
import { NotificationsView } from '../components/shared/NotificationsView';
import { ProfileSettingsView } from '../components/shared/ProfileSettingsView';

interface StudentDashboardProps {
  profile: UserProfile;
  institution: Institution | null;
  availablePortals: { id: WorkspacePortal; label: string }[];
  onSwitchPortal: (portal: WorkspacePortal) => void;
  clubs: Club[];
  myApplications: ClubApplication[];
  pendingInvitations: ClubMember[];
  events: CampusEvent[];
  sessions: PracticeSession[];
  registrations: EventRegistration[];
  waitlistEntries: EventWaitlistEntry[];
  attendance: AttendanceRecord[];
  certificates: CertificateRecord[];
  announcements: AnnouncementItem[];
  feedbackList: EventFeedback[];
  notifications: NotificationItem[];
  onGoVerify: (code?: string) => void;
  onGoPublicHome: () => void;
  onLogout: () => void;
}

export function StudentDashboard({
  profile,
  institution,
  availablePortals,
  onSwitchPortal,
  clubs,
  myApplications,
  pendingInvitations,
  events,
  sessions,
  registrations,
  waitlistEntries,
  attendance,
  certificates,
  announcements,
  feedbackList,
  notifications,
  onGoVerify,
  onGoPublicHome,
  onLogout,
}: StudentDashboardProps) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);

  // Explore Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Apply to Start a Club Modal
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<ClubApplication | null>(null);
  const [appClubName, setAppClubName] = useState('');
  const [appCategory, setAppCategory] = useState('Technical');
  const [appDesc, setAppDesc] = useState('');
  const [appReason, setAppReason] = useState('');
  const [appFacultyName, setAppFacultyName] = useState('');
  const [appContact, setAppContact] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  // Feedback Modal
  const [feedbackEvent, setFeedbackEvent] = useState<CampusEvent | null>(null);
  const [overallRating, setOverallRating] = useState(5);
  const [orgRating, setOrgRating] = useState(5);
  const [qualRating, setQualRating] = useState(5);
  const [writtenFeedback, setWrittenFeedback] = useState('');

  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const myConfirmedRegs = useMemo(
    () => registrations.filter((r) => r.userId === profile.uid && r.status === 'confirmed'),
    [registrations, profile.uid]
  );
  const myWaitlists = useMemo(
    () => waitlistEntries.filter((w) => w.userId === profile.uid && w.status === 'waiting'),
    [waitlistEntries, profile.uid]
  );
  const myAttendance = useMemo(
    () => attendance.filter((a) => a.userId === profile.uid),
    [attendance, profile.uid]
  );
  const myCerts = useMemo(
    () => certificates.filter((c) => c.userId === profile.uid),
    [certificates, profile.uid]
  );

  const approvedClubs = useMemo(
    () => clubs.filter((c) => c.status === 'approved'),
    [clubs]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((e) => {
      if (e.status === 'draft' || e.status === 'pending_approval') return false;
      const matchesCat = categoryFilter === 'All' || e.category === categoryFilter;
      const matchesQ =
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.clubName.toLowerCase().includes(q) ||
        e.venue.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [events, searchQuery, categoryFilter]);

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Home', group: 'Discover', icon: <Home className="w-4 h-4" /> },
    { id: 'explore', label: 'Explore Events', group: 'Discover', icon: <Compass className="w-4 h-4" /> },
    { id: 'clubs', label: 'Institution Clubs', group: 'Discover', icon: <Users className="w-4 h-4" /> },
    { id: 'registrations', label: 'My Registrations', group: 'Participation', icon: <Ticket className="w-4 h-4" />, badge: myConfirmedRegs.length },
    { id: 'attendance', label: 'My Attendance & Scan', group: 'Participation', icon: <ScanLine className="w-4 h-4" /> },
    { id: 'qr_pass', label: 'My QR Pass', group: 'Participation', icon: <QrCode className="w-4 h-4" /> },
    { id: 'certificates', label: 'My Certificates', group: 'Credentials', icon: <Award className="w-4 h-4" />, badge: myCerts.filter((c) => c.status === 'valid').length },
    {
      id: 'notifications',
      label: 'Notifications',
      group: 'Workspace',
      icon: <Bell className="w-4 h-4" />,
      badge: notifications.filter((n) => !n.isRead).length + pendingInvitations.length,
    },
    { id: 'profile', label: 'Profile Settings', group: 'Workspace', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleRegister = async (ev: CampusEvent) => {
    setBusyActionId(ev.id);
    try {
      const res = await registerForEvent({ event: ev, student: profile });
      showToast(
        res.outcome === 'confirmed' ? 'Seat Confirmed' : 'Added to FIFO Waitlist',
        res.outcome === 'confirmed' ? 'success' : 'info',
        res.outcome === 'confirmed'
          ? `Pass ${res.registration?.passCode} issued.`
          : 'All seats are currently taken. You are queued fairly in FIFO order.'
      );
    } catch (err) {
      showToast('Registration failed', 'error', err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSubmitClubApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institution) return;
    setSubmittingApp(true);
    try {
      if (editingApp) {
        await resubmitClubApplication({
          application: editingApp,
          updates: {
            clubName: appClubName,
            category: appCategory,
            description: appDesc,
            proposedPresidentName: profile.fullName,
            presidentEmail: profile.email || firebaseUser?.email || '',
            facultyCoordinatorName: appFacultyName,
            contactInfo: appContact,
            reason: appReason,
          },
        });
        showToast('Application resubmitted', 'success');
      } else {
        await submitClubApplication({
          institution,
          applicant: profile,
          clubName: appClubName,
          category: appCategory,
          description: appDesc,
          proposedPresidentName: profile.fullName,
          presidentEmail: profile.email || firebaseUser?.email || '',
          facultyCoordinatorName: appFacultyName,
          contactInfo: appContact,
          reason: appReason,
        });
        showToast('Club application submitted', 'success', 'Sent to Institution Head for review.');
      }
      setApplyModalOpen(false);
      setEditingApp(null);
      setAppClubName('');
      setAppDesc('');
      setAppReason('');
    } catch (err) {
      showToast('Application error', 'error', err instanceof Error ? err.message : 'Unable to submit.');
    } finally {
      setSubmittingApp(false);
    }
  };

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;
  const selectedClub = clubs.find((c) => c.id === selectedClubId) || null;

  return (
    <AppShell
      profile={profile}
      institution={institution}
      activePortal="student"
      availablePortals={availablePortals}
      onSwitchPortal={onSwitchPortal}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setActiveTab(id);
        setSelectedEventId(null);
        setSelectedClubId(null);
      }}
      notifications={notifications}
      pendingInvitations={pendingInvitations}
      onGoPublicHome={onGoPublicHome}
      onLogout={onLogout}
    >
      {/* STUDENT HOME */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="cems-card p-6 bg-gradient-to-br from-[#1F4A38] to-[#163628] text-[#FAF8F5] border-none">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs text-[#A5CEB9] font-medium">
                  <Building2 className="w-4 h-4" />
                  {institution?.name || profile.institutionName} · {profile.department || 'Campus Member'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold font-display">
                  Welcome back, {profile.fullName.split(' ')[0]}
                </h1>
                <p className="text-xs sm:text-sm text-[#D7E6DD] max-w-xl">
                  Explore approved campus events, present your rotating personal QR pass, track practice attendance
                  eligibility, or apply to start a recognized student club.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Button variant="accent" size="sm" icon={<QrCode className="w-4 h-4" />} onClick={() => setActiveTab('qr_pass')}>
                  Show My QR Pass
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-white/10 text-white border-white/25 hover:bg-white/20"
                  icon={<ScanLine className="w-4 h-4" />}
                  onClick={() => setActiveTab('attendance')}
                >
                  Scan Club QR
                </Button>
              </div>
            </div>
          </div>

          {/* Pending Club Invitations Alert */}
          {pendingInvitations.length > 0 && (
            <div className="cems-card p-4 border-l-4 border-l-[#C86442] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold">You have {pendingInvitations.length} pending Club Officer invitation(s)</p>
                <p className="text-[#5C615C] dark:text-[#A1A69F]">Accept to unlock club management tools and delegated permissions.</p>
              </div>
              <Button size="sm" variant="accent" onClick={() => setActiveTab('notifications')}>
                Review Invitations
              </Button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Confirmed Events', value: myConfirmedRegs.length, sub: `${myWaitlists.length} waitlisted` },
              { label: 'Sessions Present', value: myAttendance.filter((a) => a.status === 'present').length, sub: `${myAttendance.filter((a) => a.status === 'flagged').length} flagged` },
              { label: 'Earned Certificates', value: myCerts.filter((c) => c.status === 'valid').length, sub: 'Ready for PDF download' },
              { label: 'Institution Clubs', value: approvedClubs.length, sub: `${myApplications.length} club proposals` },
            ].map((s) => (
              <div key={s.label} className="cems-card p-5 space-y-1">
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{s.label}</p>
                <p className="text-2xl font-bold font-display tabular-nums text-[#1F4A38] dark:text-[#86C4A6]">
                  {s.value}
                </p>
                <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{s.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Featured Upcoming Events */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display">Upcoming Institution Events</h2>
                <Button size="sm" variant="ghost" onClick={() => setActiveTab('explore')}>
                  Browse All
                </Button>
              </div>
              {filteredEvents.length === 0 ? (
                <EmptyState icon={<Calendar className="w-5 h-5" />} title="No Active Events" description="Upcoming campus events from approved clubs will appear here." />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredEvents.slice(0, 4).map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => {
                        setSelectedEventId(ev.id);
                        setActiveTab('explore');
                      }}
                      className="cems-card overflow-hidden cursor-pointer hover:border-[#1F4A38] transition-colors"
                    >
                      <MediaFrame src={ev.bannerUrl} alt={ev.title} fallbackTitle={ev.title} className="w-full h-32" />
                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#1F4A38] dark:text-[#86C4A6]">{ev.clubName}</span>
                          <StatusBadge status={ev.status} />
                        </div>
                        <p className="text-sm font-bold font-display line-clamp-1">{ev.title}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
                          {ev.startDate} · {ev.venue}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Announcements Feed */}
            <div className="lg:col-span-5 space-y-4">
              <h2 className="text-base font-bold font-display flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#C86442]" />
                Club Announcements
              </h2>
              <div className="cems-card divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                {announcements.length === 0 ? (
                  <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">No club announcements posted yet.</p>
                ) : (
                  announcements.slice(0, 4).map((a) => (
                    <div key={a.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{a.title}</span>
                        <StatusBadge status={a.priority} />
                      </div>
                      <p className="text-[11px] text-[#1F4A38] dark:text-[#86C4A6] font-medium">{a.clubName}</p>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{a.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPLORE EVENTS + EVENT DETAILS */}
      {activeTab === 'explore' && !selectedEvent && (
        <div className="space-y-6">
          <PageHeader
            title="Explore Institution Events"
            subtitle={`Showing approved events exclusively within ${institution?.name || profile.institutionName}.`}
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'Explore Events' }]}
            onBack={() => setActiveTab('overview')}
          />

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events by title, club, or venue..."
              className="cems-input flex-1"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="cems-input sm:w-52"
            >
              <option value="All">All Categories</option>
              {CLUB_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {filteredEvents.length === 0 ? (
            <EmptyState icon={<Compass className="w-5 h-5" />} title="No Matching Events" description="Adjust your search keyword or category filter." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredEvents.map((ev) => {
                const reg = myConfirmedRegs.find((r) => r.eventId === ev.id);
                const wait = myWaitlists.find((w) => w.eventId === ev.id);
                return (
                  <div key={ev.id} className="cems-card overflow-hidden flex flex-col">
                    <MediaFrame src={ev.bannerUrl} alt={ev.title} fallbackTitle={ev.title} className="w-full h-40" />
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#1F4A38] dark:text-[#86C4A6]">{ev.clubName}</span>
                          <StatusBadge status={ev.status} />
                        </div>
                        <h3 className="text-base font-bold font-display line-clamp-2">{ev.title}</h3>
                        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] line-clamp-2">{ev.description}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {ev.venue} · {ev.startDate}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 pt-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                        <Button size="sm" variant="outline" className="flex-1" onClick={() => setSelectedEventId(ev.id)}>
                          Event Details
                        </Button>
                        {reg ? (
                          <StatusBadge status="confirmed" label={`Seat #${reg.seatNumber}`} />
                        ) : wait ? (
                          <StatusBadge status="waitlisted" label="On Waitlist" />
                        ) : (
                          ev.status === 'registration_open' && (
                            <Button size="sm" loading={busyActionId === ev.id} onClick={() => handleRegister(ev)}>
                              {ev.registeredCount >= ev.maxParticipants ? 'Join Waitlist' : 'Register'}
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'explore' && selectedEvent && (
        <div className="space-y-6">
          <PageHeader
            title={selectedEvent.title}
            subtitle={`Hosted by ${selectedEvent.clubName} · Faculty Coordinator: ${selectedEvent.facultyCoordinatorName || 'Assigned'}`}
            breadcrumbs={[
              { label: 'Student Portal', onClick: () => { setActiveTab('overview'); setSelectedEventId(null); } },
              { label: 'Explore Events', onClick: () => setSelectedEventId(null) },
              { label: selectedEvent.title },
            ]}
            onBack={() => setSelectedEventId(null)}
            backLabel="Back to Events"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-5">
              <div className="cems-card overflow-hidden">
                <MediaFrame src={selectedEvent.bannerUrl} alt={selectedEvent.title} className="w-full h-60" />
                <div className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={selectedEvent.status} />
                    <span className="text-xs font-medium text-[#5C615C] dark:text-[#A1A69F]">{selectedEvent.eventType} · {selectedEvent.category}</span>
                  </div>
                  <p className="text-sm text-[#1C1E1C] dark:text-[#F2EFE9] leading-relaxed">{selectedEvent.description}</p>
                  {selectedEvent.instructions && (
                    <div className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs">
                      <p className="font-semibold mb-1">Instructions &amp; Certificate Eligibility Rules</p>
                      <p className="text-[#5C615C] dark:text-[#A1A69F]">{selectedEvent.instructions}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="cems-card p-5 space-y-3">
                <h3 className="text-sm font-bold font-display">Practice &amp; Event Day Schedule</h3>
                {sessions.filter((s) => s.eventId === selectedEvent.id && s.status !== 'cancelled').length === 0 ? (
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">Schedule sessions will be posted by the club shortly.</p>
                ) : (
                  sessions
                    .filter((s) => s.eventId === selectedEvent.id && s.status !== 'cancelled')
                    .map((s) => {
                      const att = myAttendance.find((a) => a.sessionId === s.id);
                      return (
                        <div key={s.id} className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-semibold">{s.title}</p>
                            <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">
                              {s.sessionDate} · {s.startTime}–{s.endTime} · {s.location}
                            </p>
                          </div>
                          {att ? <StatusBadge status={att.status} /> : <StatusBadge status={s.status} />}
                        </div>
                      );
                    })
                )}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="cems-card p-5 space-y-4">
                <h3 className="text-sm font-bold font-display">Registration Status</h3>
                <div className="text-xs space-y-2 text-[#5C615C] dark:text-[#A1A69F]">
                  <p>Venue: <strong className="text-[#1C1E1C] dark:text-[#F2EFE9]">{selectedEvent.venue}</strong></p>
                  <p>Dates: <strong className="text-[#1C1E1C] dark:text-[#F2EFE9]">{selectedEvent.startDate} → {selectedEvent.endDate}</strong></p>
                  <p>Capacity: <strong className="font-mono text-[#1C1E1C] dark:text-[#F2EFE9]">{selectedEvent.registeredCount} / {selectedEvent.maxParticipants} seats</strong></p>
                </div>
                {(() => {
                  const reg = myConfirmedRegs.find((r) => r.eventId === selectedEvent.id);
                  const wait = myWaitlists.find((w) => w.eventId === selectedEvent.id);
                  if (reg) {
                    return (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] text-xs font-semibold">
                          Confirmed · Seat #{reg.seatNumber} · {reg.passCode}
                        </div>
                        <Button size="sm" variant="danger" className="w-full" onClick={() => cancelEventRegistration(reg)}>
                          Cancel Registration
                        </Button>
                      </div>
                    );
                  }
                  if (wait) {
                    return (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-[#EAE6F5] dark:bg-[#272336] text-[#4A3E73] dark:text-[#CFC6EE] text-xs font-semibold">
                          Queued on FIFO Waitlist
                        </div>
                        <Button size="sm" variant="outline" className="w-full" onClick={() => leaveEventWaitlist(wait)}>
                          Leave Waitlist
                        </Button>
                      </div>
                    );
                  }
                  if (selectedEvent.status === 'registration_open') {
                    return (
                      <Button className="w-full" loading={busyActionId === selectedEvent.id} onClick={() => handleRegister(selectedEvent)}>
                        {selectedEvent.registeredCount >= selectedEvent.maxParticipants ? 'Join FIFO Waitlist' : 'Register Seat Now'}
                      </Button>
                    );
                  }
                  return <StatusBadge status={selectedEvent.status} />;
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INSTITUTION CLUBS + APPLY TO START CLUB */}
      {activeTab === 'clubs' && !selectedClub && (
        <div className="space-y-6">
          <PageHeader
            title="Institution Clubs & Organizations"
            subtitle="Explore approved clubs or submit a proposal to start a new recognized student club."
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'Clubs' }]}
            onBack={() => setActiveTab('overview')}
            actions={
              <Button
                size="sm"
                icon={<PlusCircle className="w-4 h-4" />}
                onClick={() => {
                  setEditingApp(null);
                  setAppClubName('');
                  setAppDesc('');
                  setAppReason('');
                  setApplyModalOpen(true);
                }}
              >
                Apply to Start a Club
              </Button>
            }
          />

          {myApplications.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C615C] dark:text-[#A1A69F]">
                My Club Proposals ({myApplications.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myApplications.map((app) => (
                  <div key={app.id} className="cems-card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold font-display">{app.clubName}</p>
                        <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{app.category}</p>
                      </div>
                      <StatusBadge status={app.status} />
                    </div>
                    {app.reviewReason && (
                      <p className="text-xs text-[#9A4B2C] dark:text-[#EAA082]">
                        Head Review Note: {app.reviewReason}
                      </p>
                    )}
                    {app.status === 'changes_requested' && (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => {
                          setEditingApp(app);
                          setAppClubName(app.clubName);
                          setAppCategory(app.category);
                          setAppDesc(app.description);
                          setAppReason(app.reason);
                          setAppFacultyName(app.facultyCoordinatorName || '');
                          setAppContact(app.contactInfo || '');
                          setApplyModalOpen(true);
                        }}
                      >
                        Edit &amp; Resubmit Proposal
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {approvedClubs.map((club) => (
              <div key={club.id} className="cems-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <MediaFrame src={club.logoUrl} alt={club.name} className="w-11 h-11 rounded-xl shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold font-display truncate">{club.name}</h3>
                      <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F]">{club.category}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] line-clamp-3">{club.description}</p>
                </div>
                <div className="pt-3 border-t border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between text-xs">
                  <span className="text-[#5C615C] dark:text-[#A1A69F]">{club.memberCount} members</span>
                  <Button size="sm" variant="outline" onClick={() => setSelectedClubId(club.id)}>
                    View Club
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'clubs' && selectedClub && (
        <div className="space-y-6">
          <PageHeader
            title={selectedClub.name}
            subtitle={`${selectedClub.category} · President: ${selectedClub.presidentName} · Faculty: ${selectedClub.facultyCoordinatorName || 'Assigned'}`}
            breadcrumbs={[
              { label: 'Student Portal', onClick: () => { setActiveTab('overview'); setSelectedClubId(null); } },
              { label: 'Institution Clubs', onClick: () => setSelectedClubId(null) },
              { label: selectedClub.name },
            ]}
            onBack={() => setSelectedClubId(null)}
            backLabel="Back to Clubs"
          />
          <div className="cems-card p-6 space-y-4">
            <p className="text-sm leading-relaxed">{selectedClub.description}</p>
            <h3 className="text-sm font-bold font-display pt-2">Events by {selectedClub.name}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {events.filter((e) => e.clubId === selectedClub.id).map((e) => (
                <div key={e.id} className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold">{e.title}</p>
                    <p className="text-[11px] text-[#5C615C]">{e.startDate} · {e.venue}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => { setSelectedClubId(null); setSelectedEventId(e.id); setActiveTab('explore'); }}>
                    Open Event
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MY REGISTRATIONS & FEEDBACK */}
      {activeTab === 'registrations' && (
        <div className="space-y-6">
          <PageHeader
            title="My Event Registrations & Waitlist"
            subtitle="Manage confirmed event passes, cancel seats, or submit post-event feedback."
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'My Registrations' }]}
            onBack={() => setActiveTab('overview')}
          />
          {myConfirmedRegs.length === 0 && myWaitlists.length === 0 ? (
            <EmptyState
              icon={<Ticket className="w-5 h-5" />}
              title="No Event Registrations Yet"
              description="Explore upcoming institutional events and reserve a seat."
              actionLabel="Explore Events"
              onAction={() => setActiveTab('explore')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myConfirmedRegs.map((reg) => {
                const ev = events.find((e) => e.id === reg.eventId);
                const alreadyRated = feedbackList.some((f) => f.eventId === reg.eventId && f.userId === profile.uid);
                return (
                  <div key={reg.id} className="cems-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold font-display">{reg.eventTitle}</p>
                        <p className="text-xs font-mono text-[#1F4A38] dark:text-[#86C4A6] mt-0.5">
                          Seat #{reg.seatNumber} · {reg.passCode}
                        </p>
                      </div>
                      <StatusBadge status="confirmed" />
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                      {ev && !alreadyRated && (
                        <Button size="sm" variant="secondary" icon={<MessageSquarePlus className="w-3.5 h-3.5" />} onClick={() => setFeedbackEvent(ev)}>
                          Submit Feedback
                        </Button>
                      )}
                      {alreadyRated && <StatusBadge status="completed" label="Feedback Submitted" />}
                      <Button size="sm" variant="outline" onClick={() => cancelEventRegistration(reg)}>
                        Cancel Seat
                      </Button>
                    </div>
                  </div>
                );
              })}
              {myWaitlists.map((w) => (
                <div key={w.id} className="cems-card p-5 space-y-3 border-l-4 border-l-[#7D6FB3]">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold font-display">{w.eventTitle}</p>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">FIFO Waitlist Queue</p>
                    </div>
                    <StatusBadge status="waitlisted" />
                  </div>
                  <Button size="sm" variant="outline" onClick={() => leaveEventWaitlist(w)}>
                    Leave Waitlist
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY ATTENDANCE & METHOD A SCANNER */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <PageHeader
            title="My Attendance & Rotating QR Scanner"
            subtitle="Scan a club officer's 10-second rotating QR (Method A) and monitor certificate eligibility progress."
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'My Attendance' }]}
            onBack={() => setActiveTab('overview')}
          />

          <QrAttendanceScanner student={profile} events={events} sessions={sessions} registrations={myConfirmedRegs} />

          <div className="cems-card p-5 space-y-3">
            <h3 className="text-sm font-bold font-display flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#1F4A38] dark:text-[#86C4A6]" />
              Attendance History ({myAttendance.length})
            </h3>
            {myAttendance.length === 0 ? (
              <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No attendance scans recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                {myAttendance.map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold">{a.sessionTitle}</p>
                      <p className="text-[11px] text-[#5C615C] dark:text-[#A1A69F] capitalize">
                        Method: {a.verificationMethod.replace(/_/g, ' ')} {a.flagReason ? `· ${a.flagReason}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* METHOD B: STUDENT PERSONAL QR PASS */}
      {activeTab === 'qr_pass' && (
        <div className="space-y-6">
          <PageHeader
            title="My Personal Attendance QR Pass"
            subtitle="Method B check-in: present this cryptographic pass to an authorized club organizer."
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'My QR Pass' }]}
            onBack={() => setActiveTab('overview')}
          />
          <StudentPersonalQrPass student={profile} />
        </div>
      )}

      {/* MY CERTIFICATES */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          <PageHeader
            title="My Verified Certificates"
            subtitle="Download archival PDF credentials or open the public verification link."
            breadcrumbs={[{ label: 'Student Portal', onClick: () => setActiveTab('overview') }, { label: 'My Certificates' }]}
            onBack={() => setActiveTab('overview')}
          />
          {myCerts.length === 0 ? (
            <EmptyState
              icon={<Award className="w-5 h-5" />}
              title="No Certificates Issued Yet"
              description="Satisfy your institution's minimum practice session attendance and Event Day presence to earn verified certificates."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myCerts.map((cert) => (
                <div key={cert.id} className="cems-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold font-display">{cert.eventTitle}</p>
                      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                        {cert.clubName} · {cert.institutionName}
                      </p>
                    </div>
                    <StatusBadge status={cert.status} />
                  </div>
                  <p className="text-xs font-mono text-[#1F4A38] dark:text-[#86C4A6]">
                    ID: {cert.certificateCode} · Issued {cert.issueDate}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                    <Button size="sm" icon={<Download className="w-3.5 h-3.5" />} onClick={() => downloadCertificatePdf(cert)}>
                      Download PDF
                    </Button>
                    <Button size="sm" variant="outline" icon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => onGoVerify(cert.certificateCode)}>
                      Public Verify
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'notifications' && (
        <NotificationsView notifications={notifications} pendingInvitations={pendingInvitations} clubs={clubs} />
      )}
      {activeTab === 'profile' && <ProfileSettingsView />}

      {/* Apply to Start a Club Modal */}
      <Modal
        open={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        title={editingApp ? 'Edit & Resubmit Club Application' : 'Apply to Establish a New Club'}
        subtitle={`Submitted to Institution Head of ${institution?.name || profile.institutionName}`}
      >
        <form onSubmit={handleSubmitClubApplication} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Proposed Club Name</label>
              <input type="text" required value={appClubName} onChange={(e) => setAppClubName(e.target.value)} placeholder="e.g. AI & Systems Guild" className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select value={appCategory} onChange={(e) => setAppCategory(e.target.value)} className="cems-input">
                {CLUB_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Suggested Faculty Advisor (Optional)</label>
              <input type="text" value={appFacultyName} onChange={(e) => setAppFacultyName(e.target.value)} placeholder="Dr. Sharma" className="cems-input" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Phone / Handle</label>
              <input type="text" value={appContact} onChange={(e) => setAppContact(e.target.value)} placeholder="+91-..." className="cems-input" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Club Charter &amp; Activities</label>
            <textarea rows={3} required value={appDesc} onChange={(e) => setAppDesc(e.target.value)} placeholder="Describe weekly workshops, competitions, and student membership..." className="cems-input" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Justification for New Club</label>
            <textarea rows={2} required value={appReason} onChange={(e) => setAppReason(e.target.value)} placeholder="Why does our campus need this organization?" className="cems-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setApplyModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submittingApp}>{editingApp ? 'Resubmit Application' : 'Submit to Institution Head'}</Button>
          </div>
        </form>
      </Modal>

      {/* Event Feedback Modal */}
      <Modal
        open={Boolean(feedbackEvent)}
        onClose={() => setFeedbackEvent(null)}
        title={`Event Feedback · ${feedbackEvent?.title || ''}`}
      >
        {feedbackEvent && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await submitEventFeedback({
                event: feedbackEvent,
                student: profile,
                overallRating,
                organizationRating: orgRating,
                qualityRating: qualRating,
                writtenFeedback,
              });
              showToast('Thank you for your feedback!', 'success');
              setFeedbackEvent(null);
              setWrittenFeedback('');
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Overall (1–5)</label>
                <input type="number" min={1} max={5} value={overallRating} onChange={(e) => setOverallRating(Number(e.target.value))} className="cems-input" />
              </div>
              <div>
                <label className="block font-medium mb-1">Organization</label>
                <input type="number" min={1} max={5} value={orgRating} onChange={(e) => setOrgRating(Number(e.target.value))} className="cems-input" />
              </div>
              <div>
                <label className="block font-medium mb-1">Session Quality</label>
                <input type="number" min={1} max={5} value={qualRating} onChange={(e) => setQualRating(Number(e.target.value))} className="cems-input" />
              </div>
            </div>
            <textarea
              rows={3}
              required
              value={writtenFeedback}
              onChange={(e) => setWrittenFeedback(e.target.value)}
              placeholder="Share what went well and any suggestions for organizers..."
              className="cems-input"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFeedbackEvent(null)}>Cancel</Button>
              <Button type="submit">Submit Feedback</Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
