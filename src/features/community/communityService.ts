import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { extractTopK, HashTable, mergeSort, RankedScoreItem } from '../../dsa';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  AttendanceRecord,
  CertificateRecord,
  Club,
  ClubMember,
  DirectoryProfile,
  EventRecord,
  GalleryItem,
  UserProfile,
  VolunteerShift,
  VolunteerSignup,
} from '../../lib/types';

export async function fetchDirectoryProfiles(institutionId: string): Promise<DirectoryProfile[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'directory_profiles'),
        where('institutionId', '==', institutionId),
        limit(120)
      )
    );
    return snap.docs.map((d) => d.data() as DirectoryProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'directory_profiles');
  }
}

export async function fetchGalleryItems(institutionId: string): Promise<GalleryItem[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'gallery_items'),
        where('institutionId', '==', institutionId),
        limit(40)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'gallery_items');
  }
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }
  const bitmap = await createImageBitmap(file);
  const maxDim = 840;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas image compression unavailable.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  let quality = 0.72;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 165000 && quality > 0.32) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > 175000) {
    throw new Error('Image remains too large after compression. Choose a smaller photo.');
  }
  return dataUrl;
}

export async function createGalleryItem(input: {
  profile: UserProfile;
  club: Club;
  event?: EventRecord | null;
  caption: string;
  imageUrl: string;
}): Promise<string> {
  const cleanUrl = input.imageUrl.trim();
  if (
    !cleanUrl.startsWith('https://') &&
    !cleanUrl.startsWith('data:image/jpeg;base64,') &&
    !cleanUrl.startsWith('data:image/png;base64,') &&
    !cleanUrl.startsWith('data:image/webp;base64,')
  ) {
    throw new Error('Image URL must use https:// or compressed JPEG/PNG/WebP data.');
  }
  const ref = doc(collection(db, 'gallery_items'));
  try {
    await setDoc(ref, {
      itemId: ref.id,
      institutionId: input.club.institutionId,
      collegeAdminUid: input.club.collegeAdminUid,
      clubId: input.club.clubId,
      clubName: input.club.name,
      eventId: input.event?.eventId || '',
      eventTitle: input.event?.title || '',
      caption: input.caption.trim().slice(0, 300),
      imageUrl: cleanUrl,
      authorUid: input.profile.uid,
      authorName: input.profile.fullName.trim().slice(0, 120),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gallery_items/${ref.id}`);
  }
}

export async function deleteGalleryItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'gallery_items', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gallery_items/${itemId}`);
  }
}

export async function fetchVolunteerShifts(institutionId: string): Promise<VolunteerShift[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'volunteer_shifts'),
        where('institutionId', '==', institutionId),
        limit(50)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VolunteerShift, 'id'>) }))
      .sort((a, b) => a.startTimeMs - b.startTimeMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'volunteer_shifts');
  }
}

export async function fetchVolunteerSignups(institutionId: string): Promise<VolunteerSignup[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'volunteer_signups'),
        where('institutionId', '==', institutionId),
        limit(120)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VolunteerSignup, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'volunteer_signups');
  }
}

export async function createVolunteerShift(input: {
  profile: UserProfile;
  event: EventRecord;
  title: string;
  description: string;
  slots: number;
  hoursAwarded: number;
  startTimeMs: number;
  endTimeMs: number;
}): Promise<string> {
  const ref = doc(collection(db, 'volunteer_shifts'));
  const now = serverTimestamp();
  try {
    await setDoc(ref, {
      shiftId: ref.id,
      institutionId: input.event.institutionId,
      collegeAdminUid: input.event.collegeAdminUid,
      eventId: input.event.eventId,
      eventTitle: input.event.title,
      clubId: input.event.clubId,
      clubName: input.event.clubName,
      title: input.title.trim().slice(0, 120),
      description: input.description.trim().slice(0, 500),
      slots: Math.min(500, Math.max(1, Math.round(input.slots))),
      filledCount: 0,
      hoursAwarded: Math.min(100, Math.max(0.5, Number(input.hoursAwarded) || 1)),
      startTimeMs: Math.round(input.startTimeMs),
      endTimeMs: Math.round(input.endTimeMs),
      createdBy: input.profile.uid,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `volunteer_shifts/${ref.id}`);
  }
}

export async function signupForShiftTransaction(
  profile: UserProfile,
  shift: VolunteerShift
): Promise<void> {
  const shiftRef = doc(db, 'volunteer_shifts', shift.shiftId);
  const signupId = `${shift.shiftId}_${profile.uid}`;
  const signupRef = doc(db, 'volunteer_signups', signupId);

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(shiftRef);
      if (!sSnap.exists()) throw new Error('Volunteer shift not found.');
      const live = sSnap.data() as VolunteerShift;
      if (live.filledCount >= live.slots) {
        throw new Error('All volunteer slots for this shift are currently filled.');
      }
      const existingSnap = await tx.get(signupRef);
      const now = serverTimestamp();
      tx.update(shiftRef, {
        filledCount: live.filledCount + 1,
        updatedAt: now,
      });
      if (existingSnap.exists()) {
        const cur = existingSnap.data() as VolunteerSignup;
        if (cur.status !== 'cancelled') {
          throw new Error('You are already signed up for this shift.');
        }
        tx.update(signupRef, {
          status: 'assigned',
          hoursCredited: 0,
          updatedAt: now,
        });
      } else {
        tx.set(signupRef, {
          signupId,
          shiftId: live.shiftId,
          eventId: live.eventId,
          eventTitle: live.eventTitle,
          clubId: live.clubId,
          institutionId: live.institutionId,
          collegeAdminUid: live.collegeAdminUid,
          uid: profile.uid,
          studentName: profile.fullName.trim().slice(0, 120),
          rollNumber: (profile.rollNumber || '').trim().slice(0, 40),
          status: 'assigned',
          hoursCredited: 0,
          markedByUid: '',
          createdAt: now,
          updatedAt: now,
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `volunteer_signups/${signupId}`);
  }
}

export async function cancelShiftSignupTransaction(
  profile: UserProfile,
  shiftId: string
): Promise<void> {
  const shiftRef = doc(db, 'volunteer_shifts', shiftId);
  const signupId = `${shiftId}_${profile.uid}`;
  const signupRef = doc(db, 'volunteer_signups', signupId);

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(shiftRef);
      const uSnap = await tx.get(signupRef);
      if (!sSnap.exists() || !uSnap.exists()) throw new Error('Signup not found.');
      const live = sSnap.data() as VolunteerShift;
      const signup = uSnap.data() as VolunteerSignup;
      if (signup.status !== 'assigned') throw new Error('Only assigned signups can be cancelled.');
      const now = serverTimestamp();
      tx.update(shiftRef, {
        filledCount: Math.max(0, live.filledCount - 1),
        updatedAt: now,
      });
      tx.update(signupRef, {
        status: 'cancelled',
        hoursCredited: 0,
        updatedAt: now,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `volunteer_signups/${signupId}`);
  }
}

export async function markVolunteerCompleted(
  signup: VolunteerSignup,
  markerUid: string,
  hoursCredited: number
): Promise<void> {
  try {
    await updateDoc(doc(db, 'volunteer_signups', signup.signupId), {
      status: 'completed',
      hoursCredited: Math.max(0.5, Math.min(100, Number(hoursCredited) || 1)),
      markedByUid: markerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_signups/${signup.signupId}`);
  }
}

export interface StudentScoreRow extends RankedScoreItem {
  label: string;
  department: string;
  attendances: number;
  certificates: number;
  clubsCount: number;
  volunteerHours: number;
}

export function computeTopStudents(
  profiles: DirectoryProfile[],
  attendance: AttendanceRecord[],
  certificates: CertificateRecord[],
  memberships: ClubMember[],
  signups: VolunteerSignup[],
  k = 10
): StudentScoreRow[] {
  const rows = new HashTable<StudentScoreRow>(64);
  for (const p of profiles) {
    rows.set(p.uid, {
      id: p.uid,
      label: p.fullName,
      department: p.department || '-',
      score: 0,
      attendances: 0,
      certificates: 0,
      clubsCount: 0,
      volunteerHours: 0,
    });
  }

  for (const a of attendance) {
    if (a.status !== 'present') continue;
    const row = rows.get(a.uid);
    if (row) {
      row.attendances += 1;
      row.score += 20;
    }
  }
  for (const c of certificates) {
    if (c.status !== 'valid') continue;
    const row = rows.get(c.uid);
    if (row) {
      row.certificates += 1;
      row.score += 30;
    }
  }
  for (const m of memberships) {
    if (m.status !== 'active') continue;
    const row = rows.get(m.uid);
    if (row) {
      row.clubsCount += 1;
      row.score += 10;
    }
  }
  for (const s of signups) {
    if (s.status !== 'completed') continue;
    const row = rows.get(s.uid);
    if (row) {
      row.volunteerHours += s.hoursCredited || 0;
      row.score += 15 + Math.round((s.hoursCredited || 0) * 5);
    }
  }

  return extractTopK(
    rows.entries().map((entry) => entry.value),
    k
  );
}

export interface ClubRankingRow {
  clubId: string;
  name: string;
  category: string;
  memberCount: number;
  eventsCount: number;
  attendanceCount: number;
  activityScore: number;
}

export function computeClubRankings(
  clubs: Club[],
  events: EventRecord[],
  attendance: AttendanceRecord[]
): ClubRankingRow[] {
  const eventCounts = new HashTable<number>(32);
  for (const ev of events) {
    if (ev.status !== 'cancelled') {
      eventCounts.set(ev.clubId, (eventCounts.get(ev.clubId) || 0) + 1);
    }
  }
  const attCounts = new HashTable<number>(32);
  for (const a of attendance) {
    if (a.status === 'present') {
      attCounts.set(a.clubId, (attCounts.get(a.clubId) || 0) + 1);
    }
  }

  const rows: ClubRankingRow[] = clubs
    .filter((c) => c.status === 'active')
    .map((c) => {
      const eventsCount = eventCounts.get(c.clubId) || 0;
      const attendanceCount = attCounts.get(c.clubId) || 0;
      return {
        clubId: c.clubId,
        name: c.name,
        category: c.category,
        memberCount: c.memberCount,
        eventsCount,
        attendanceCount,
        activityScore: c.memberCount * 5 + eventsCount * 25 + attendanceCount * 10,
      };
    });

  return mergeSort(rows, (a, b) => b.activityScore - a.activityScore);
}
