import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { HashTable } from '../../dsa';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  AttendanceRecord,
  CertificateRecord,
  CertificateStatus,
  EventRecord,
  EventRegistration,
  PublicCertificateRecord,
  UserProfile,
} from '../../lib/types';

export function generateVerificationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `CEMS_${chars.slice(0, 5)}_${chars.slice(5, 10)}`;
}

export async function fetchMyCertificates(uid: string): Promise<CertificateRecord[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'certificates'), where('uid', '==', uid), limit(60))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) }))
      .sort((a, b) => (b.issuedAt?.toMillis?.() || 0) - (a.issuedAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'certificates');
  }
}

export async function fetchCollegeCertificates(institutionId: string): Promise<CertificateRecord[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'certificates'),
        where('institutionId', '==', institutionId),
        limit(120)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) }))
      .sort((a, b) => (b.issuedAt?.toMillis?.() || 0) - (a.issuedAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'certificates');
  }
}

export async function lookupPublicCertificate(
  code: string
): Promise<PublicCertificateRecord | null> {
  const clean = code.trim().toUpperCase();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(clean)) {
    throw new Error('Enter a valid certificate verification code.');
  }
  try {
    const snap = await getDoc(doc(db, 'public_certificates', clean));
    if (!snap.exists()) return null;
    return snap.data() as PublicCertificateRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `public_certificates/${clean}`);
  }
}

export async function updateEventCertificateRules(input: {
  eventId: string;
  requireAttendanceForCert: boolean;
  minCertHours: number;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'events', input.eventId), {
      requireAttendanceForCert: input.requireAttendanceForCert,
      minCertHours: Math.max(0, Math.min(200, Number(input.minCertHours) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${input.eventId}`);
  }
}

export interface EligibleCandidate {
  uid: string;
  studentName: string;
  rollNumber: string;
  department: string;
  attendanceStatus: 'present' | 'flagged' | 'none';
  alreadyIssued: boolean;
}

export function computeEligibleCandidates(
  event: EventRecord,
  registrations: EventRegistration[],
  attendance: AttendanceRecord[],
  existingCertificates: CertificateRecord[]
): EligibleCandidate[] {
  const attendanceMap = new HashTable<AttendanceRecord>(64);
  for (const rec of attendance) {
    if (rec.eventId === event.eventId) {
      attendanceMap.set(rec.uid, rec);
    }
  }

  const certMap = new HashTable<CertificateRecord>(64);
  for (const cert of existingCertificates) {
    if (cert.eventId === event.eventId) {
      certMap.set(cert.uid, cert);
    }
  }

  const results: EligibleCandidate[] = [];
  for (const reg of registrations) {
    if (reg.eventId !== event.eventId || reg.status !== 'confirmed') continue;
    const att = attendanceMap.get(reg.uid);
    const attState: 'present' | 'flagged' | 'none' =
      att?.status === 'present' ? 'present' : att?.status === 'flagged' ? 'flagged' : 'none';
    if (event.requireAttendanceForCert && attState !== 'present') {
      continue;
    }
    results.push({
      uid: reg.uid,
      studentName: reg.studentName,
      rollNumber: reg.rollNumber || '',
      department: reg.department || '',
      attendanceStatus: attState,
      alreadyIssued: Boolean(certMap.get(reg.uid)),
    });
  }
  return results;
}

export async function issueCertificatesBatch(input: {
  facultyProfile: UserProfile;
  collegeName: string;
  event: EventRecord;
  candidates: EligibleCandidate[];
  roleLabel: string;
  hoursAwarded: number;
}): Promise<CertificateRecord[]> {
  const pending = input.candidates.filter((c) => !c.alreadyIssued);
  if (pending.length === 0) return [];

  const issued: CertificateRecord[] = [];
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const cleanRole = input.roleLabel.trim().slice(0, 60) || 'Participant';
  const cleanHours = Math.max(0, Math.min(500, Number(input.hoursAwarded) || 0));

  for (const cand of pending.slice(0, 100)) {
    const certificateId = `${input.event.eventId}_${cand.uid}`;
    const verificationCode = generateVerificationCode();

    const privPayload = {
      certificateId,
      verificationCode,
      institutionId: input.event.institutionId,
      collegeAdminUid: input.event.collegeAdminUid,
      collegeName: input.collegeName.trim().slice(0, 140) || 'Verified Campus',
      eventId: input.event.eventId,
      eventTitle: input.event.title,
      clubId: input.event.clubId,
      clubName: input.event.clubName,
      uid: cand.uid,
      studentName: cand.studentName.trim().slice(0, 120),
      rollNumber: cand.rollNumber.trim().slice(0, 40),
      department: cand.department.trim().slice(0, 80),
      roleLabel: cleanRole,
      hoursAwarded: cleanHours,
      status: 'valid' as CertificateStatus,
      issuedByUid: input.facultyProfile.uid,
      issuedByName: input.facultyProfile.fullName.trim().slice(0, 120),
      issuedAt: now,
      updatedAt: now,
    };

    const pubPayload = {
      verificationCode,
      studentName: privPayload.studentName,
      eventTitle: input.event.title,
      clubName: input.event.clubName,
      collegeName: privPayload.collegeName,
      roleLabel: cleanRole,
      hoursAwarded: cleanHours,
      status: 'valid' as CertificateStatus,
      issuedAt: now,
      updatedAt: now,
    };

    batch.set(doc(db, 'certificates', certificateId), privPayload);
    batch.set(doc(db, 'public_certificates', verificationCode), pubPayload);
    issued.push({ id: certificateId, ...(privPayload as unknown as Omit<CertificateRecord, 'id'>) });
  }

  try {
    await batch.commit();
    return issued;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'certificates');
  }
}

export async function toggleCertificateStatus(
  cert: CertificateRecord,
  nextStatus: CertificateStatus,
  reason: string
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.update(doc(db, 'certificates', cert.certificateId), {
    status: nextStatus,
    revokedReason: nextStatus === 'revoked' ? reason.trim().slice(0, 400) || 'Revoked by faculty' : '',
    updatedAt: now,
  });
  batch.update(doc(db, 'public_certificates', cert.verificationCode), {
    status: nextStatus,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `certificates/${cert.certificateId}`);
  }
}

export async function downloadCertificatePdf(cert: CertificateRecord): Promise<void> {
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const w = docPdf.internal.pageSize.getWidth();
  const h = docPdf.internal.pageSize.getHeight();

  docPdf.setFillColor(250, 248, 245);
  docPdf.rect(0, 0, w, h, 'F');
  docPdf.setDrawColor(31, 74, 56);
  docPdf.setLineWidth(4);
  docPdf.rect(28, 28, w - 56, h - 56);
  docPdf.setLineWidth(1);
  docPdf.rect(38, 38, w - 76, h - 76);

  docPdf.setTextColor(31, 74, 56);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(13);
  docPdf.text(cert.collegeName.toUpperCase(), w / 2, 86, { align: 'center' });

  docPdf.setTextColor(28, 30, 28);
  docPdf.setFontSize(30);
  docPdf.text('CERTIFICATE OF ACHIEVEMENT', w / 2, 140, { align: 'center' });

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(13);
  docPdf.setTextColor(92, 97, 92);
  docPdf.text('This is proudly presented to', w / 2, 188, { align: 'center' });

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(26);
  docPdf.setTextColor(31, 74, 56);
  docPdf.text(cert.studentName, w / 2, 232, { align: 'center' });

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(13);
  docPdf.setTextColor(28, 30, 28);
  docPdf.text(
    `for active contribution as ${cert.roleLabel} in "${cert.eventTitle}"`,
    w / 2,
    276,
    { align: 'center' }
  );
  docPdf.text(
    `organised by ${cert.clubName} (${cert.hoursAwarded} credited hours).`,
    w / 2,
    300,
    { align: 'center' }
  );

  const issuedStr = cert.issuedAt?.toDate
    ? cert.issuedAt.toDate().toLocaleDateString()
    : new Date().toLocaleDateString();
  docPdf.setFontSize(11);
  docPdf.setTextColor(92, 97, 92);
  docPdf.text(`Issued by: ${cert.issuedByName}`, 72, h - 96);
  docPdf.text(`Issued on: ${issuedStr}`, 72, h - 78);
  docPdf.text(`Verification Code: ${cert.verificationCode}`, 72, h - 60);

  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(cert.verificationCode)}`;
  const qrData = await QRCode.toDataURL(verifyUrl, { width: 120, margin: 1 });
  docPdf.addImage(qrData, 'PNG', w - 165, h - 165, 96, 96);
  docPdf.setFontSize(9);
  docPdf.text('Scan to verify', w - 117, h - 58, { align: 'center' });

  docPdf.save(`CEMS_${cert.verificationCode}.pdf`);
}

export function downloadTranscriptPdf(input: {
  profile: UserProfile;
  collegeName: string;
  certificates: CertificateRecord[];
  attendedCount: number;
  volunteerHours: number;
}): void {
  const validCerts = input.certificates.filter((c) => c.status === 'valid');
  const totalCertHours = validCerts.reduce((sum, c) => sum + (c.hoursAwarded || 0), 0);

  const docPdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const w = docPdf.internal.pageSize.getWidth();

  docPdf.setFillColor(31, 74, 56);
  docPdf.rect(0, 0, w, 92, 'F');
  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(18);
  docPdf.text('CO-CURRICULAR ACTIVITY TRANSCRIPT', 44, 42);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(11);
  docPdf.text(input.collegeName, 44, 64);

  docPdf.setTextColor(28, 30, 28);
  docPdf.setFontSize(11);
  docPdf.text(`Student: ${input.profile.fullName}`, 44, 126);
  docPdf.text(`Roll Number: ${input.profile.rollNumber || '-'}`, 44, 144);
  docPdf.text(`Department: ${input.profile.department || '-'}`, 44, 162);
  docPdf.text(
    `Summary: ${validCerts.length} Certificates · ${totalCertHours} Event Hours · ${input.attendedCount} Verified Attendances · ${input.volunteerHours} Volunteer Hours`,
    44,
    186
  );

  docPdf.setDrawColor(211, 204, 192);
  docPdf.line(44, 202, w - 44, 202);

  let y = 228;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('Verified Certificates', 44, y);
  y += 20;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);
  if (validCerts.length === 0) {
    docPdf.text('No valid certificates recorded yet.', 44, y);
  } else {
    for (const c of validCerts) {
      if (y > 760) {
        docPdf.addPage();
        y = 56;
      }
      const dateStr = c.issuedAt?.toDate ? c.issuedAt.toDate().toLocaleDateString() : '-';
      docPdf.text(
        `• ${c.eventTitle} (${c.clubName}) — ${c.roleLabel}, ${c.hoursAwarded}h · ${dateStr} · ${c.verificationCode}`,
        44,
        y,
        { maxWidth: w - 88 }
      );
      y += 24;
    }
  }

  docPdf.save(`CEMS_Transcript_${input.profile.rollNumber || input.profile.uid.slice(0, 8)}.pdf`);
}
