import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspacePortal } from './components/layout/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage, AuthScreenMode } from './pages/AuthPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import { InstitutionHeadDashboard } from './dashboards/InstitutionHeadDashboard';
import { ClubDashboard } from './dashboards/ClubDashboard';
import { StudentDashboard } from './dashboards/StudentDashboard';
import {
  AnnouncementItem,
  AttendanceRecord,
  AuditLogEntry,
  CampusEvent,
  CertificateRecord,
  Club,
  ClubApplication,
  ClubFinanceEntry,
  ClubMember,
  EventFeedback,
  EventRegistration,
  EventWaitlistEntry,
  NotificationItem,
  PracticeSession,
  UserProfile,
} from './types';

function mergeSnapshots<T extends { id: string }>(...lists: T[][]): T[] {
  const map = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

type PublicView = 'landing' | 'auth' | 'verify' | 'workspace';

function AppRoot() {
  const {
    firebaseUser,
    profile,
    institution,
    clubMemberships,
    pendingClubInvitations,
    needsOnboarding,
    loading,
    authReady,
    isEmailVerified,
    isInstitutionHead,
    isPlatformAdmin,
    logout,
  } = useAuth();

  const [view, setView] = useState<PublicView>('landing');
  const [authMode, setAuthMode] = useState<AuthScreenMode>('signin');
  const [verifyCode, setVerifyCode] = useState('');
  const [activePortal, setActivePortal] = useState<WorkspacePortal>('student');

  // Tenant-Scoped Live Collections
  const [institutionUsers, setInstitutionUsers] = useState<UserProfile[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [clubApplications, setClubApplications] = useState<ClubApplication[]>([]);
  const [clubMembers, setClubMembers] = useState<ClubMember[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [waitlistEntries, setWaitlistEntries] = useState<EventWaitlistEntry[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [financeEntries, setFinanceEntries] = useState<ClubFinanceEntry[]>([]);
  const [feedbackList, setFeedbackList] = useState<EventFeedback[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Parse URL params on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get('verify');
    if (v) {
      setVerifyCode(v);
      setView('verify');
    }
  }, []);

  // Automatically enter workspace once authenticated & onboarded
  useEffect(() => {
    if (!authReady) return;
    if (firebaseUser && (!isEmailVerified || needsOnboarding)) {
      setView('auth');
    } else if (firebaseUser && isEmailVerified && profile && view === 'auth') {
      setView('workspace');
    } else if (!firebaseUser && view === 'workspace') {
      setView('landing');
    }
  }, [authReady, firebaseUser, isEmailVerified, needsOnboarding, profile, view]);

  // Default portal preference when profile loads
  useEffect(() => {
    if (!profile) return;
    if (isInstitutionHead) {
      setActivePortal('institution_head');
    } else if (clubMemberships.length > 0 || profile.role === 'Club Officer' || profile.role === 'Faculty Coordinator') {
      setActivePortal('club');
    } else {
      setActivePortal('student');
    }
  }, [profile?.uid, isInstitutionHead, clubMemberships.length]);

  // Subscribe to strictly institution-isolated Firestore streams
  useEffect(() => {
    if (!firebaseUser || !isEmailVerified || !profile || !profile.institutionId) {
      setInstitutionUsers([]);
      setClubs([]);
      setClubApplications([]);
      setClubMembers([]);
      setEvents([]);
      setSessions([]);
      setRegistrations([]);
      setWaitlistEntries([]);
      setAttendance([]);
      setCertificates([]);
      setAnnouncements([]);
      setFinanceEntries([]);
      setFeedbackList([]);
      setNotifications([]);
      setAuditLogs([]);
      return;
    }

    const uid = firebaseUser.uid;
    const instId = profile.institutionId;
    const unsubs: Unsubscribe[] = [];

    const subscribeDual = <T extends { id: string }>(
      colName: string,
      qA: ReturnType<typeof query>,
      qB: ReturnType<typeof query> | null,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      let listA: T[] = [];
      let listB: T[] = [];
      unsubs.push(
        onSnapshot(
          qA,
          (snap) => {
            listA = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
            setter(mergeSnapshots(listA, listB));
          },
          () => {}
        )
      );
      if (qB) {
        unsubs.push(
          onSnapshot(
            qB,
            (snap) => {
              listB = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
              setter(mergeSnapshots(listA, listB));
            },
            () => {}
          )
        );
      }
    };

    // 1. Directory Profiles within this Institution
    unsubs.push(
      onSnapshot(
        query(collection(db, 'public_profiles'), where('institutionId', '==', instId), where('isActive', '==', true)),
        (snap) => {
          setInstitutionUsers(snap.docs.map((d) => d.data() as UserProfile));
        },
        () => {}
      )
    );

    // 2. Notifications for current user
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('userId', '==', uid)),
        (snap) => {
          setNotifications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));
        },
        () => {}
      )
    );

    if (isInstitutionHead) {
      const headFilter = (col: string) =>
        isPlatformAdmin && col === 'institutions'
          ? query(collection(db, col))
          : query(
              collection(db, col),
              where('institutionOwnerUid', '==', institution?.ownerUid || uid),
              where('institutionId', '==', instId)
            );

      subscribeDual<Club>('clubs', headFilter('clubs'), null, setClubs);
      subscribeDual<ClubApplication>('club_applications', headFilter('club_applications'), null, setClubApplications);
      subscribeDual<ClubMember>('club_members', headFilter('club_members'), null, setClubMembers);
      subscribeDual<CampusEvent>('events', headFilter('events'), null, setEvents);
      subscribeDual<PracticeSession>('practice_sessions', headFilter('practice_sessions'), null, setSessions);
      subscribeDual<EventRegistration>('registrations', headFilter('registrations'), null, setRegistrations);
      subscribeDual<EventWaitlistEntry>('event_waitlist', headFilter('event_waitlist'), null, setWaitlistEntries);
      subscribeDual<AttendanceRecord>('attendance', headFilter('attendance'), null, setAttendance);
      subscribeDual<CertificateRecord>('certificates', headFilter('certificates'), null, setCertificates);
      subscribeDual<AnnouncementItem>('announcements', headFilter('announcements'), null, setAnnouncements);
      subscribeDual<ClubFinanceEntry>('club_finance', headFilter('club_finance'), null, setFinanceEntries);
      subscribeDual<EventFeedback>('feedback', headFilter('feedback'), null, setFeedbackList);
      subscribeDual<AuditLogEntry>('audit_logs', headFilter('audit_logs'), null, setAuditLogs);
    } else {
      subscribeDual<Club>(
        'clubs',
        query(collection(db, 'clubs'), where('institutionId', '==', instId), where('status', '==', 'approved')),
        query(collection(db, 'clubs'), where('presidentUid', '==', uid)),
        setClubs
      );
      subscribeDual<ClubApplication>(
        'club_applications',
        query(collection(db, 'club_applications'), where('applicantUid', '==', uid), where('institutionId', '==', instId)),
        null,
        setClubApplications
      );
      subscribeDual<ClubMember>(
        'club_members',
        query(collection(db, 'club_members'), where('userId', '==', uid)),
        query(collection(db, 'club_members'), where('authorizedUids', 'array-contains', uid)),
        setClubMembers
      );
      subscribeDual<CampusEvent>(
        'events',
        query(
          collection(db, 'events'),
          where('institutionId', '==', instId),
          where('status', 'in', ['approved', 'registration_open', 'registration_closed', 'ongoing', 'completed'])
        ),
        query(collection(db, 'events'), where('authorizedUids', 'array-contains', uid)),
        setEvents
      );
      subscribeDual<PracticeSession>(
        'practice_sessions',
        query(
          collection(db, 'practice_sessions'),
          where('institutionId', '==', instId),
          where('status', 'in', ['scheduled', 'active', 'completed', 'cancelled'])
        ),
        null,
        setSessions
      );
      subscribeDual<EventRegistration>(
        'registrations',
        query(collection(db, 'registrations'), where('userId', '==', uid)),
        query(collection(db, 'registrations'), where('authorizedUids', 'array-contains', uid)),
        setRegistrations
      );
      subscribeDual<EventWaitlistEntry>(
        'event_waitlist',
        query(collection(db, 'event_waitlist'), where('userId', '==', uid)),
        query(collection(db, 'event_waitlist'), where('authorizedUids', 'array-contains', uid)),
        setWaitlistEntries
      );
      subscribeDual<AttendanceRecord>(
        'attendance',
        query(collection(db, 'attendance'), where('userId', '==', uid)),
        query(collection(db, 'attendance'), where('authorizedUids', 'array-contains', uid)),
        setAttendance
      );
      subscribeDual<CertificateRecord>(
        'certificates',
        query(collection(db, 'certificates'), where('userId', '==', uid)),
        query(collection(db, 'certificates'), where('authorizedUids', 'array-contains', uid)),
        setCertificates
      );
      subscribeDual<AnnouncementItem>(
        'announcements',
        query(collection(db, 'announcements'), where('institutionId', '==', instId), where('isPublished', '==', true)),
        null,
        setAnnouncements
      );
      subscribeDual<ClubFinanceEntry>(
        'club_finance',
        query(collection(db, 'club_finance'), where('authorizedUids', 'array-contains', uid)),
        null,
        setFinanceEntries
      );
      subscribeDual<EventFeedback>(
        'feedback',
        query(collection(db, 'feedback'), where('userId', '==', uid)),
        query(collection(db, 'feedback'), where('authorizedUids', 'array-contains', uid)),
        setFeedbackList
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser, isEmailVerified, profile, institution?.ownerUid, isInstitutionHead, isPlatformAdmin]);

  const managedClubs = useMemo(() => {
    if (!profile) return [];
    if (isInstitutionHead) return clubs;
    const memberClubIds = new Set(clubMemberships.map((m) => m.clubId));
    return clubs.filter(
      (c) =>
        c.status === 'approved' &&
        (memberClubIds.has(c.id) ||
          c.presidentUid === profile.uid ||
          c.facultyCoordinatorUid === profile.uid)
    );
  }, [clubs, clubMemberships, isInstitutionHead, profile]);

  const availablePortals = useMemo(() => {
    const portals: { id: WorkspacePortal; label: string }[] = [];
    if (isInstitutionHead) {
      portals.push({ id: 'institution_head', label: 'Institution Head Portal' });
    }
    if (isInstitutionHead || managedClubs.length > 0) {
      portals.push({ id: 'club', label: 'Club Operations Portal' });
    }
    portals.push({ id: 'student', label: 'Student Portal' });
    return portals;
  }, [isInstitutionHead, managedClubs.length]);

  const safePortal: WorkspacePortal = useMemo(() => {
    if (availablePortals.some((p) => p.id === activePortal)) return activePortal;
    return availablePortals[0]?.id || 'student';
  }, [availablePortals, activePortal]);

  if (loading && !authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#1F4A38] mx-auto animate-pulse" />
          <p className="text-xs font-medium text-[#5C615C] dark:text-[#A1A69F]">
            Initializing CEMS Institutional Workspace...
          </p>
        </div>
      </div>
    );
  }

  if (view === 'verify') {
    return <VerifyCertificatePage initialCode={verifyCode} onBack={() => setView('landing')} />;
  }

  if (
    view === 'auth' ||
    (firebaseUser && (!isEmailVerified || needsOnboarding || (!profile && view === 'workspace')))
  ) {
    return (
      <AuthPage
        initialMode={authMode}
        onBack={() => setView('landing')}
      />
    );
  }

  if (view === 'workspace' && firebaseUser && isEmailVerified && profile) {
    if (safePortal === 'institution_head' && isInstitutionHead) {
      return (
        <InstitutionHeadDashboard
          profile={profile}
          institution={institution}
          availablePortals={availablePortals}
          onSwitchPortal={setActivePortal}
          clubs={clubs}
          clubApplications={clubApplications}
          clubMembers={clubMembers}
          events={events}
          registrations={registrations}
          attendance={attendance}
          certificates={certificates}
          institutionUsers={institutionUsers}
          notifications={notifications}
          auditLogs={auditLogs}
          onGoPublicHome={() => setView('landing')}
          onLogout={async () => {
            await logout();
            setView('landing');
          }}
        />
      );
    }

    if (safePortal === 'club' && (isInstitutionHead || managedClubs.length > 0)) {
      return (
        <ClubDashboard
          profile={profile}
          institution={institution}
          availablePortals={availablePortals}
          onSwitchPortal={setActivePortal}
          managedClubs={managedClubs}
          clubMembers={clubMembers}
          institutionUsers={institutionUsers}
          events={events}
          sessions={sessions}
          registrations={registrations}
          waitlistEntries={waitlistEntries}
          attendance={attendance}
          certificates={certificates}
          announcements={announcements}
          financeEntries={financeEntries}
          feedbackList={feedbackList}
          notifications={notifications}
          pendingInvitations={pendingClubInvitations}
          isHeadOrPlatformAdmin={isInstitutionHead}
          onGoPublicHome={() => setView('landing')}
          onLogout={async () => {
            await logout();
            setView('landing');
          }}
        />
      );
    }

    return (
      <StudentDashboard
        profile={profile}
        institution={institution}
        availablePortals={availablePortals}
        onSwitchPortal={setActivePortal}
        clubs={clubs}
        myApplications={clubApplications.filter((a) => a.applicantUid === profile.uid)}
        pendingInvitations={pendingClubInvitations}
        events={events}
        sessions={sessions}
        registrations={registrations}
        waitlistEntries={waitlistEntries}
        attendance={attendance}
        certificates={certificates}
        announcements={announcements}
        feedbackList={feedbackList}
        notifications={notifications}
        onGoVerify={(code) => {
          setVerifyCode(code || '');
          setView('verify');
        }}
        onGoPublicHome={() => setView('landing')}
        onLogout={async () => {
          await logout();
          setView('landing');
        }}
      />
    );
  }

  return (
    <LandingPage
      isAuthenticated={Boolean(firebaseUser && isEmailVerified && profile)}
      userRoleLabel={profile?.role}
      onGoWorkspace={() => setView('workspace')}
      onGoAuth={(mode = 'signin') => {
        setAuthMode(mode);
        setView('auth');
      }}
      onGoVerify={(code) => {
        setVerifyCode(code || '');
        setView('verify');
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppRoot />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
