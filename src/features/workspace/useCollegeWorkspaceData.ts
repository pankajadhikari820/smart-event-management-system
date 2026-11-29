import { useCallback, useEffect, useRef, useState } from 'react';
import { LRUCache } from '../../dsa';
import {
  AnnouncementItem,
  AttendanceRecord,
  AttendanceSession,
  CertificateRecord,
  Club,
  ClubMember,
  DirectoryProfile,
  EventRecord,
  EventRegistration,
  GalleryItem,
  NotificationItem,
  UserProfile,
  VolunteerShift,
  VolunteerSignup,
} from '../../lib/types';
import { fetchCollegeClubMembers, fetchCollegeClubs } from '../clubs/clubService';
import { fetchCollegeEvents, fetchMyRegistrations } from '../events/eventService';
import {
  dispatchNotificationWithEmail,
  fetchCollegeAnnouncements,
  fetchMyNotifications,
} from '../notifications/notificationService';
import { fetchCollegeAttendance, fetchCollegeSessions } from '../attendance/attendanceService';
import { fetchCollegeCertificates, fetchMyCertificates } from '../certificates/certificateService';
import {
  fetchDirectoryProfiles,
  fetchGalleryItems,
  fetchVolunteerShifts,
  fetchVolunteerSignups,
} from '../community/communityService';

export interface RecentHistoryEntry {
  id: string;
  label: string;
  kind: string;
}

export function useCollegeWorkspaceData(profile: UserProfile) {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [memberships, setMemberships] = useState<ClubMember[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<EventRegistration[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [directoryProfiles, setDirectoryProfiles] = useState<DirectoryProfile[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [volunteerShifts, setVolunteerShifts] = useState<VolunteerShift[]>([]);
  const [volunteerSignups, setVolunteerSignups] = useState<VolunteerSignup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const lruRef = useRef<LRUCache<string, RecentHistoryEntry>>(new LRUCache(8));
  const [recentlyViewed, setRecentlyViewed] = useState<RecentHistoryEntry[]>([]);

  const recordRecent = useCallback((id: string, label: string, kind: string) => {
    lruRef.current.put(id, { id, label, kind });
    setRecentlyViewed(lruRef.current.entries().map((e) => e.value));
  }, []);

  const refresh = useCallback(async () => {
    const instId = profile.institutionId;
    if (!instId) return;
    setLoading(true);
    setLoadError(null);
    const isFacultyOrAdmin =
      profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

    try {
      const [
        nextClubs,
        nextMemberships,
        nextEvents,
        nextRegs,
        nextNotifs,
        nextAnns,
        nextSessions,
        nextAtt,
        nextCerts,
        nextDirs,
        nextGallery,
        nextShifts,
        nextSignups,
      ] = await Promise.all([
        fetchCollegeClubs(instId),
        fetchCollegeClubMembers(instId),
        fetchCollegeEvents(instId),
        fetchMyRegistrations(instId, profile.uid),
        fetchMyNotifications(profile.uid),
        fetchCollegeAnnouncements(instId),
        fetchCollegeSessions(instId),
        fetchCollegeAttendance(instId),
        isFacultyOrAdmin ? fetchCollegeCertificates(instId) : fetchMyCertificates(profile.uid),
        fetchDirectoryProfiles(instId),
        fetchGalleryItems(instId),
        fetchVolunteerShifts(instId),
        fetchVolunteerSignups(instId),
      ]);

      setClubs(nextClubs);
      setMemberships(nextMemberships);
      setEvents(nextEvents);
      setMyRegistrations(nextRegs);
      setNotifications(nextNotifs);
      setAnnouncements(nextAnns);
      setSessions(nextSessions);
      setAttendanceRecords(nextAtt);
      setCertificates(nextCerts);
      setDirectoryProfiles(nextDirs);
      setGalleryItems(nextGallery);
      setVolunteerShifts(nextShifts);
      setVolunteerSignups(nextSignups);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [profile.institutionId, profile.role, profile.uid]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const notifyEventLifecycle = useCallback(
    async (payload: {
      kind: 'created' | 'published' | 'registered' | 'waitlist_promoted';
      eventTitle: string;
      targetUid?: string;
      extraInfo?: string;
    }) => {
      const recipientUid = payload.targetUid || profile.uid;
      const titles: Record<typeof payload.kind, string> = {
        created: `Event submitted: ${payload.eventTitle}`,
        published: `Event approved: ${payload.eventTitle}`,
        registered: `Registration update: ${payload.eventTitle}`,
        waitlist_promoted: `Waitlist spot opened: ${payload.eventTitle}`,
      };
      const bodies: Record<typeof payload.kind, string> = {
        created: `${payload.eventTitle} is queued for Faculty Coordinator approval.`,
        published: `${payload.eventTitle} is now published and open for student registration.`,
        registered:
          payload.extraInfo === 'waitlisted'
            ? `You were placed on the waitlist for ${payload.eventTitle}.`
            : `Your seat for ${payload.eventTitle} is confirmed.`,
        waitlist_promoted: `A seat opened and the waitlist promoted a student to confirmed for ${payload.eventTitle}.`,
      };
      const typeMap = {
        created: 'event',
        published: 'event',
        registered: 'registration',
        waitlist_promoted: 'waitlist',
      } as const;

      try {
        await dispatchNotificationWithEmail({
          profile,
          recipientUid,
          recipientEmail: recipientUid === profile.uid ? profile.email : undefined,
          type: typeMap[payload.kind],
          title: titles[payload.kind],
          body: bodies[payload.kind],
          sendEmail: recipientUid === profile.uid,
        });
      } catch {
        // Notification failures never block primary business transactions.
      }
    },
    [profile]
  );

  const notifyClubUpdate = useCallback(
    async (clubName: string, kind: 'created' | 'approved') => {
      try {
        await dispatchNotificationWithEmail({
          profile,
          recipientUid: profile.uid,
          recipientEmail: profile.email,
          type: 'club',
          title: kind === 'approved' ? `Club approved: ${clubName}` : `Club applied: ${clubName}`,
          body:
            kind === 'approved'
              ? `${clubName} is now active in your campus directory.`
              : `${clubName} has been submitted for Faculty/Admin review.`,
          sendEmail: true,
        });
      } catch {
        // Non-blocking
      }
    },
    [profile]
  );

  const notifyCertificatesIssued = useCallback(
    async (eventTitle: string, recipientUids: string[]) => {
      for (const uid of recipientUids.slice(0, 25)) {
        try {
          await dispatchNotificationWithEmail({
            profile,
            recipientUid: uid,
            type: 'certificate',
            title: `Certificate issued: ${eventTitle}`,
            body: `Your verified certificate for ${eventTitle} is now ready to download in CEMS.`,
            sendEmail: false,
          });
        } catch {
          // Non-blocking
        }
      }
    },
    [profile]
  );

  return {
    clubs,
    memberships,
    events,
    myRegistrations,
    notifications,
    announcements,
    sessions,
    attendanceRecords,
    certificates,
    directoryProfiles,
    galleryItems,
    volunteerShifts,
    volunteerSignups,
    loading,
    loadError,
    recentlyViewed,
    recordRecent,
    refresh,
    notifyEventLifecycle,
    notifyClubUpdate,
    notifyCertificatesIssued,
  };
}
