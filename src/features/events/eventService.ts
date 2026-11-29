import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  Club,
  EventRecord,
  EventRegistration,
  EventStatus,
  UserProfile,
} from '../../lib/types';
import { MinHeap } from '../../dsa';

export async function fetchCollegeEvents(institutionId: string): Promise<EventRecord[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'events'),
        where('institutionId', '==', institutionId),
        limit(60)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EventRecord, 'id'>) }))
      .sort((a, b) => a.startTimeMs - b.startTimeMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'events');
  }
}

export async function fetchMyRegistrations(
  institutionId: string,
  uid: string
): Promise<EventRegistration[]> {
  if (!institutionId || !uid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'registrations'),
        where('institutionId', '==', institutionId),
        where('uid', '==', uid),
        limit(60)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRegistration, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'registrations');
  }
}

export async function fetchEventRegistrations(
  institutionId: string,
  eventId: string
): Promise<EventRegistration[]> {
  if (!institutionId || !eventId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'registrations'),
        where('institutionId', '==', institutionId),
        where('eventId', '==', eventId),
        limit(120)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EventRegistration, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'registrations');
  }
}

export interface SaveEventInput {
  profile: UserProfile;
  club: Club;
  title: string;
  description: string;
  category: string;
  venue: string;
  startTimeMs: number;
  endTimeMs: number;
  capacity: number;
  volunteerSlots: number;
  requireAttendanceForCert: boolean;
  minCertHours: number;
  initialStatus: 'draft' | 'pending_approval' | 'published';
}

export async function createEventRecord(input: SaveEventInput): Promise<string> {
  const { profile, club } = input;
  const eventRef = doc(collection(db, 'events'));
  const eventId = eventRef.id;
  const now = serverTimestamp();

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';
  const status: EventStatus =
    input.initialStatus === 'published' && !isFacultyOrAdmin
      ? 'pending_approval'
      : input.initialStatus;

  const batch = writeBatch(db);
  batch.set(eventRef, {
    eventId,
    institutionId: profile.institutionId,
    collegeAdminUid: profile.collegeAdminUid,
    clubId: club.clubId,
    clubName: club.name,
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 1200),
    category: input.category.trim().slice(0, 60),
    venue: input.venue.trim().slice(0, 140),
    startTimeMs: Math.round(input.startTimeMs),
    endTimeMs: Math.round(input.endTimeMs),
    capacity: Math.max(1, Math.round(input.capacity)),
    registeredCount: 0,
    waitlistCount: 0,
    status,
    createdBy: profile.uid,
    createdByName: profile.fullName.trim().slice(0, 120),
    approvedByUid: status === 'published' ? profile.uid : '',
    rejectionReason: '',
    requireAttendanceForCert: Boolean(input.requireAttendanceForCert),
    minCertHours: Math.max(0, Number(input.minCertHours) || 0),
    volunteerSlots: Math.max(0, Math.round(input.volunteerSlots)),
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return eventId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${eventId}`);
  }
}

export async function transitionEventStatus(
  event: EventRecord,
  nextStatus: EventStatus,
  actorUid: string,
  rejectionReason = ''
): Promise<void> {
  const batch = writeBatch(db);
  const updates: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  };
  if (nextStatus === 'published') {
    updates.approvedByUid = actorUid;
    updates.rejectionReason = '';
  } else if (nextStatus === 'draft' && rejectionReason.trim()) {
    updates.rejectionReason = rejectionReason.trim().slice(0, 400);
  }
  batch.update(doc(db, 'events', event.id), updates);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${event.id}`);
  }
}

export async function registerForEventTransaction(
  event: EventRecord,
  profile: UserProfile
): Promise<'confirmed' | 'waitlisted'> {
  const registrationId = `${event.eventId}_${profile.uid}`;
  const eventRef = doc(db, 'events', event.eventId);
  const regRef = doc(db, 'registrations', registrationId);

  try {
    return await runTransaction(db, async (tx) => {
      const [evtSnap, regSnap] = await Promise.all([tx.get(eventRef), tx.get(regRef)]);
      if (!evtSnap.exists()) {
        throw new Error('Event no longer exists.');
      }
      const liveEvent = evtSnap.data() as EventRecord;
      if (liveEvent.status !== 'published' && liveEvent.status !== 'ongoing') {
        throw new Error('Registrations are only open for published or ongoing events.');
      }

      const existingReg = regSnap.exists() ? (regSnap.data() as EventRegistration) : null;
      if (existingReg && existingReg.status !== 'cancelled') {
        throw new Error('You are already registered or waitlisted for this event.');
      }

      const isConfirmed = liveEvent.registeredCount < liveEvent.capacity;
      const nextStatus: 'confirmed' | 'waitlisted' = isConfirmed ? 'confirmed' : 'waitlisted';
      const waitlistPos = isConfirmed ? 0 : Date.now();
      const now = serverTimestamp();

      tx.update(eventRef, {
        registeredCount: isConfirmed ? liveEvent.registeredCount + 1 : liveEvent.registeredCount,
        waitlistCount: isConfirmed ? liveEvent.waitlistCount : liveEvent.waitlistCount + 1,
        updatedAt: now,
      });

      if (existingReg) {
        tx.update(regRef, {
          status: nextStatus,
          waitlistPosition: waitlistPos,
          updatedAt: now,
        });
      } else {
        tx.set(regRef, {
          registrationId,
          eventId: liveEvent.eventId,
          eventTitle: liveEvent.title,
          clubId: liveEvent.clubId,
          institutionId: liveEvent.institutionId,
          collegeAdminUid: liveEvent.collegeAdminUid,
          uid: profile.uid,
          studentName: profile.fullName.trim().slice(0, 120),
          rollNumber: (profile.rollNumber || '').trim().slice(0, 40),
          department: (profile.department || '').trim().slice(0, 80),
          status: nextStatus,
          waitlistPosition: waitlistPos,
          attendanceStatus: 'none',
          createdAt: now,
          updatedAt: now,
        });
      }

      return nextStatus;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `registrations/${registrationId}`);
  }
}

export interface CancelResult {
  promotedStudentUid: string | null;
  promotedStudentName: string | null;
}

export async function cancelRegistrationWithWaitlistPromotion(
  event: EventRecord,
  profile: UserProfile
): Promise<CancelResult> {
  const registrationId = `${event.eventId}_${profile.uid}`;
  const eventRef = doc(db, 'events', event.eventId);
  const regRef = doc(db, 'registrations', registrationId);

  // Pre-fetch waitlisted registrations and rank via MinHeap (O(log n))
  const allRegs = await fetchEventRegistrations(event.institutionId, event.eventId);
  const waitlistHeap = new MinHeap<EventRegistration>(
    (a, b) => a.waitlistPosition - b.waitlistPosition
  );
  for (const r of allRegs) {
    if (r.status === 'waitlisted' && r.uid !== profile.uid) {
      waitlistHeap.push(r);
    }
  }
  const candidate = waitlistHeap.pop() || null;

  try {
    return await runTransaction(db, async (tx) => {
      const [evtSnap, myRegSnap] = await Promise.all([tx.get(eventRef), tx.get(regRef)]);
      if (!evtSnap.exists() || !myRegSnap.exists()) {
        throw new Error('Registration not found.');
      }

      const liveEvent = evtSnap.data() as EventRecord;
      const myReg = myRegSnap.data() as EventRegistration;
      if (myReg.status === 'cancelled') {
        throw new Error('Registration is already cancelled.');
      }

      let promotedRegSnap = null;
      if (myReg.status === 'confirmed' && candidate) {
        const candRef = doc(db, 'registrations', candidate.registrationId);
        const snap = await tx.get(candRef);
        if (snap.exists() && (snap.data() as EventRegistration).status === 'waitlisted') {
          promotedRegSnap = snap;
        }
      }

      const now = serverTimestamp();
      tx.update(regRef, {
        status: 'cancelled',
        waitlistPosition: 0,
        updatedAt: now,
      });

      if (myReg.status === 'waitlisted') {
        tx.update(eventRef, {
          waitlistCount: Math.max(0, liveEvent.waitlistCount - 1),
          updatedAt: now,
        });
        return { promotedStudentUid: null, promotedStudentName: null };
      }

      if (promotedRegSnap) {
        const promoted = promotedRegSnap.data() as EventRegistration;
        tx.update(promotedRegSnap.ref, {
          status: 'confirmed',
          waitlistPosition: 0,
          updatedAt: now,
        });
        tx.update(eventRef, {
          waitlistCount: Math.max(0, liveEvent.waitlistCount - 1),
          updatedAt: now,
        });
        return {
          promotedStudentUid: promoted.uid,
          promotedStudentName: promoted.studentName,
        };
      }

      tx.update(eventRef, {
        registeredCount: Math.max(0, liveEvent.registeredCount - 1),
        updatedAt: now,
      });
      return { promotedStudentUid: null, promotedStudentName: null };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${registrationId}`);
  }
}
