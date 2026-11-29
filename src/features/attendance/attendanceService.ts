import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  AttendanceRecord,
  AttendanceSession,
  EventRecord,
  UserProfile,
} from '../../lib/types';

export function randomQrToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export async function captureCurrentPosition(): Promise<{
  lat: number;
  lng: number;
  accuracyMeters: number;
}> {
  if (!('geolocation' in navigator)) {
    throw new Error('Geolocation is not supported by this browser.');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracyMeters = Math.max(1, Math.round(pos.coords.accuracy || 50));
        if (lat === 0 && lng === 0) {
          reject(new Error('GPS returned invalid (0, 0) coordinates. Please enable precise location.'));
          return;
        }
        resolve({ lat, lng, accuracyMeters });
      },
      (err) => {
        reject(new Error(err.message || 'Unable to capture device GPS location.'));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

export async function getBrowserDeviceHash(): Promise<string> {
  let salt = localStorage.getItem('cems_device_salt');
  if (!salt) {
    salt = randomQrToken();
    localStorage.setItem('cems_device_salt', salt);
  }
  const raw = [
    navigator.userAgent,
    navigator.platform,
    `${window.screen.width}x${window.screen.height}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    salt,
  ].join('|');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(buf))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchCollegeSessions(institutionId: string): Promise<AttendanceSession[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'attendance_sessions'),
        where('institutionId', '==', institutionId),
        limit(40)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceSession, 'id'>) }))
      .sort((a, b) => (b.startedAt?.toMillis?.() || 0) - (a.startedAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'attendance_sessions');
  }
}

export async function fetchCollegeAttendance(institutionId: string): Promise<AttendanceRecord[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'attendance'),
        where('institutionId', '==', institutionId),
        limit(120)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'attendance');
  }
}

export async function startAttendanceSession(input: {
  profile: UserProfile;
  event: EventRecord;
  venueLat: number;
  venueLng: number;
  radiusMeters: number;
  maxAccuracyMeters: number;
}): Promise<{ sessionId: string; initialToken: string }> {
  if (input.venueLat === 0 && input.venueLng === 0) {
    throw new Error('Cannot start session with (0, 0) coordinates.');
  }

  const sessionRef = doc(collection(db, 'attendance_sessions'));
  const sessionId = sessionRef.id;
  const initialToken = randomQrToken();
  const now = serverTimestamp();
  const expiresAt = Timestamp.fromMillis(Date.now() + 25_000);

  const batch = writeBatch(db);
  batch.set(sessionRef, {
    sessionId,
    eventId: input.event.eventId,
    eventTitle: input.event.title,
    clubId: input.event.clubId,
    institutionId: input.event.institutionId,
    collegeAdminUid: input.event.collegeAdminUid,
    organiserUid: input.profile.uid,
    organiserName: input.profile.fullName.trim().slice(0, 120),
    venueName: input.event.venue,
    venueLat: input.venueLat,
    venueLng: input.venueLng,
    radiusMeters: Math.min(1000, Math.max(20, Math.round(input.radiusMeters))),
    maxAccuracyMeters: Math.min(1000, Math.max(20, Math.round(input.maxAccuracyMeters))),
    status: 'active',
    startedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'qr_tokens', sessionId), {
    sessionId,
    eventId: input.event.eventId,
    institutionId: input.event.institutionId,
    collegeAdminUid: input.event.collegeAdminUid,
    organiserUid: input.profile.uid,
    currentToken: initialToken,
    previousToken: '',
    rotationCount: 1,
    rotatedAt: now,
    expiresAt,
  });

  try {
    await batch.commit();
    return { sessionId, initialToken };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance_sessions/${sessionId}`);
  }
}

export async function rotateSessionQrToken(
  sessionId: string,
  previousToken: string,
  nextToken: string,
  rotationCount: number
): Promise<void> {
  try {
    await updateDoc(doc(db, 'qr_tokens', sessionId), {
      currentToken: nextToken,
      previousToken,
      rotationCount,
      rotatedAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 25_000),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `qr_tokens/${sessionId}`);
  }
}

export async function endAttendanceSession(sessionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance_sessions', sessionId), {
      status: 'ended',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance_sessions/${sessionId}`);
  }
}

export async function submitStudentQrAttendance(input: {
  profile: UserProfile;
  sessionId: string;
  eventId: string;
  token: string;
}): Promise<{ status: 'present' | 'flagged'; flagReason: string; distanceMeters: number }> {
  const sessionSnap = await getDoc(doc(db, 'attendance_sessions', input.sessionId));
  if (!sessionSnap.exists()) {
    throw new Error('Attendance session not found.');
  }
  const session = sessionSnap.data() as AttendanceSession;
  if (session.status !== 'active') {
    throw new Error('This attendance session has already ended.');
  }
  if (session.eventId !== input.eventId) {
    throw new Error('QR code does not belong to the selected event.');
  }

  const pos = await captureCurrentPosition();
  const distanceMeters = haversineDistanceMeters(
    pos.lat,
    pos.lng,
    session.venueLat,
    session.venueLng
  );

  if (distanceMeters > session.radiusMeters) {
    throw new Error(
      `You are ${distanceMeters}m from ${session.venueName} (max allowed ${session.radiusMeters}m).`
    );
  }

  const deviceHash = await getBrowserDeviceHash();
  const deviceKey = `${session.eventId}_${deviceHash}`;
  const deviceSnap = await getDoc(doc(db, 'attendance_devices', deviceKey));

  const reasons: string[] = [];
  if (pos.accuracyMeters > session.maxAccuracyMeters) {
    reasons.push(`Low GPS accuracy (${pos.accuracyMeters}m > ${session.maxAccuracyMeters}m)`);
  }
  if (deviceSnap.exists() && deviceSnap.data().firstUid !== input.profile.uid) {
    reasons.push('Browser/device fingerprint already used by another attendee');
  }

  const status: 'present' | 'flagged' = reasons.length > 0 ? 'flagged' : 'present';
  const flagReason = reasons.join('; ').slice(0, 300);

  const attendanceId = `${session.eventId}_${input.profile.uid}`;
  const now = serverTimestamp();
  const batch = writeBatch(db);

  if (!deviceSnap.exists()) {
    batch.set(doc(db, 'attendance_devices', deviceKey), {
      deviceKey,
      eventId: session.eventId,
      institutionId: session.institutionId,
      collegeAdminUid: session.collegeAdminUid,
      firstUid: input.profile.uid,
      deviceHash,
      createdAt: now,
    });
  }

  batch.set(doc(db, 'attendance', attendanceId), {
    attendanceId,
    sessionId: session.sessionId,
    eventId: session.eventId,
    eventTitle: session.eventTitle,
    clubId: session.clubId,
    institutionId: session.institutionId,
    collegeAdminUid: session.collegeAdminUid,
    uid: input.profile.uid,
    studentName: input.profile.fullName.trim().slice(0, 120),
    rollNumber: (input.profile.rollNumber || '').trim().slice(0, 40),
    submittedToken: input.token.trim(),
    lat: pos.lat,
    lng: pos.lng,
    accuracyMeters: pos.accuracyMeters,
    distanceMeters,
    deviceHash,
    status,
    flagReason,
    reviewedByUid: '',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { status, flagReason, distanceMeters };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance/${attendanceId}`);
  }
}

export async function reviewFlaggedAttendance(
  record: AttendanceRecord,
  reviewerUid: string,
  decision: 'present' | 'rejected',
  note: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance', record.id), {
      status: decision,
      flagReason: note.trim().slice(0, 300),
      reviewedByUid: reviewerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${record.id}`);
  }
}
