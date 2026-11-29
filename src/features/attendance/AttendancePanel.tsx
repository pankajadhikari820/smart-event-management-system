import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { MapPin, QrCode, ShieldCheck } from 'lucide-react';
import { RingBuffer } from '../../dsa';
import {
  AttendanceRecord,
  AttendanceSession,
  Club,
  ClubMember,
  EventRecord,
  UserProfile,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  captureCurrentPosition,
  endAttendanceSession,
  randomQrToken,
  reviewFlaggedAttendance,
  rotateSessionQrToken,
  startAttendanceSession,
  submitStudentQrAttendance,
} from './attendanceService';
import { QrScannerBox } from './QrScannerBox';

interface AttendancePanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  sessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

export function AttendancePanel({
  profile,
  clubs,
  memberships,
  events,
  sessions,
  attendanceRecords,
  onRefresh,
}: AttendancePanelProps) {
  const { showToast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [radiusMeters, setRadiusMeters] = useState(100);
  const [maxAccuracyMeters, setMaxAccuracyMeters] = useState(150);
  const [busy, setBusy] = useState(false);

  const [hostingSession, setHostingSession] = useState<AttendanceSession | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrPayloadJson, setQrPayloadJson] = useState<string>('');
  const [rotationCount, setRotationCount] = useState(0);
  const tokenRingRef = useRef<RingBuffer<string>>(new RingBuffer<string>(2));

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const hostableEvents = useMemo(() => {
    return events.filter((ev) => {
      if (ev.status !== 'published' && ev.status !== 'ongoing') return false;
      if (isFacultyOrAdmin) return true;
      const club = clubs.find((c) => c.clubId === ev.clubId);
      if (club?.leadUid === profile.uid) return true;
      return memberships.some(
        (m) =>
          m.clubId === ev.clubId &&
          m.uid === profile.uid &&
          m.status === 'active' &&
          (m.permissions.includes('scan_qr') || m.permissions.includes('manage_events'))
      );
    });
  }, [clubs, events, isFacultyOrAdmin, memberships, profile.uid]);

  useEffect(() => {
    if (!selectedEventId && hostableEvents.length > 0) {
      setSelectedEventId(hostableEvents[0].eventId);
    }
  }, [hostableEvents, selectedEventId]);

  const renderQr = async (sessionId: string, eventId: string, token: string) => {
    const payload = JSON.stringify({ s: sessionId, e: eventId, t: token });
    setQrPayloadJson(payload);
    const dataUrl = await QRCode.toDataURL(payload, { width: 240, margin: 2 });
    setQrDataUrl(dataUrl);
  };

  useEffect(() => {
    if (!hostingSession || hostingSession.status !== 'active') return;
    const timer = window.setInterval(() => {
      const prev = tokenRingRef.current.latest() || '';
      const next = randomQrToken();
      tokenRingRef.current.push(next);
      setRotationCount((c) => {
        const nextCount = c + 1;
        void rotateSessionQrToken(hostingSession.sessionId, prev, next, nextCount).then(() =>
          renderQr(hostingSession.sessionId, hostingSession.eventId, next)
        );
        return nextCount;
      });
    }, 10_000);

    return () => window.clearInterval(timer);
  }, [hostingSession]);

  const handleStartSession = async () => {
    const ev = hostableEvents.find((e) => e.eventId === selectedEventId);
    if (!ev) return;
    setBusy(true);
    try {
      const pos = await captureCurrentPosition();
      const { sessionId, initialToken } = await startAttendanceSession({
        profile,
        event: ev,
        venueLat: pos.lat,
        venueLng: pos.lng,
        radiusMeters,
        maxAccuracyMeters,
      });

      tokenRingRef.current = new RingBuffer<string>(2);
      tokenRingRef.current.push(initialToken);
      setRotationCount(1);
      await renderQr(sessionId, ev.eventId, initialToken);

      setHostingSession({
        id: sessionId,
        sessionId,
        eventId: ev.eventId,
        eventTitle: ev.title,
        clubId: ev.clubId,
        institutionId: ev.institutionId,
        collegeAdminUid: ev.collegeAdminUid,
        organiserUid: profile.uid,
        organiserName: profile.fullName,
        venueName: ev.venue,
        venueLat: pos.lat,
        venueLng: pos.lng,
        radiusMeters,
        maxAccuracyMeters,
        status: 'active',
        startedAt: null as unknown as AttendanceSession['startedAt'],
        updatedAt: null as unknown as AttendanceSession['updatedAt'],
      });
      showToast(
        `QR session started at (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}).`,
        'success'
      );
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start QR session.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEndSession = async (sessionId: string) => {
    setBusy(true);
    try {
      await endAttendanceSession(sessionId);
      setHostingSession(null);
      setQrDataUrl('');
      setQrPayloadJson('');
      showToast('Attendance session ended.', 'info');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to end session.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentDecoded = async (sessionId: string, eventId: string, token: string) => {
    setBusy(true);
    try {
      const res = await submitStudentQrAttendance({
        profile,
        sessionId,
        eventId,
        token,
      });
      showToast(
        res.status === 'present'
          ? `Attendance verified (${res.distanceMeters}m from venue).`
          : `Attendance recorded as Flagged for Faculty review: ${res.flagReason}`,
        res.status === 'present' ? 'success' : 'info'
      );
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Check-in rejected.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (rec: AttendanceRecord, decision: 'present' | 'rejected') => {
    setBusy(true);
    try {
      await reviewFlaggedAttendance(
        rec,
        profile.uid,
        decision,
        decision === 'present' ? 'Approved by Faculty Coordinator' : 'Rejected by Faculty Coordinator'
      );
      showToast(`Attendance for ${rec.studentName} marked ${decision}.`, 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const myRecords = attendanceRecords.filter((r) => r.uid === profile.uid);
  const flaggedRecords = attendanceRecords.filter((r) => r.status === 'flagged');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Student Check-in Scanner */}
        <div className="lg:col-span-6 cems-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <h2 className="text-base font-semibold">Student QR Check-In</h2>
          </div>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
            Scan the organiser’s rotating 10-second QR code. Rules check confirmed registration,
            server token expiry, active venue GPS radius, and device fingerprint.
          </p>
          <QrScannerBox
            disabled={busy}
            onDecodedPayload={(s, e, t) => void handleStudentDecoded(s, e, t)}
          />
        </div>

        {/* Organiser Live QR Session Terminal */}
        <div className="lg:col-span-6 cems-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <h2 className="text-base font-semibold">Organiser Rotating QR Terminal</h2>
          </div>

          {hostableEvents.length === 0 ? (
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Only Club Leads, Core Team with QR permission, or Faculty/College Admins can launch a
              session for a published/ongoing event.
            </p>
          ) : hostingSession ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="Live rotating attendance QR code"
                    className="w-44 h-44 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white p-2"
                  />
                )}
                <div className="space-y-2 text-xs min-w-0 flex-1">
                  <p className="font-semibold text-sm">{hostingSession.eventTitle}</p>
                  <p className="text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                    Rotates every 10s (RingBuffer window: 2) · Cycle #{rotationCount}
                  </p>
                  <p className="text-[#5C615C] dark:text-[#A1A69F] font-mono tabular-nums">
                    Venue GPS: {hostingSession.venueLat.toFixed(4)}, {hostingSession.venueLng.toFixed(4)} ·{' '}
                    Radius {hostingSession.radiusMeters}m
                  </p>
                  <div className="p-2 rounded bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] font-mono text-[11px] break-all">
                    {qrPayloadJson}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEndSession(hostingSession.sessionId)}
                    className="px-3.5 py-2 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium"
                  >
                    End Session
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Published / Ongoing Event</label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="cems-input text-xs"
                >
                  {hostableEvents.map((ev) => (
                    <option key={ev.eventId} value={ev.eventId}>
                      {ev.title} ({ev.venue})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Radius (meters)</label>
                  <input
                    type="number"
                    min={20}
                    max={1000}
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(Number(e.target.value))}
                    className="cems-input text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Max GPS Accuracy (m)</label>
                  <input
                    type="number"
                    min={20}
                    max={1000}
                    value={maxAccuracyMeters}
                    onChange={(e) => setMaxAccuracyMeters(Number(e.target.value))}
                    className="cems-input text-xs tabular-nums"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartSession()}
                className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
              >
                {busy ? 'Capturing GPS...' : 'Capture Venue GPS & Start QR Session'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Faculty / Admin Flagged Attendance Review */}
      {isFacultyOrAdmin && flaggedRecords.length > 0 && (
        <div className="cems-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D97706]" />
            <h3 className="text-sm font-semibold">
              Flagged Attendance Requiring Faculty Review ({flaggedRecords.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
            {flaggedRecords.map((rec) => (
              <div
                key={rec.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-semibold">
                    {rec.studentName} · {rec.eventTitle}
                  </p>
                  <p className="text-[#D97706]">{rec.flagReason}</p>
                  <p className="font-mono text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                    Distance: {rec.distanceMeters}m · Accuracy: {rec.accuracyMeters}m
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReview(rec, 'present')}
                    className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white font-medium"
                  >
                    Approve Present
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReview(rec, 'rejected')}
                    className="px-3 py-1.5 rounded-lg border border-[#DC2626] text-[#DC2626] font-medium"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Sessions & Student History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cems-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
            <h3 className="text-sm font-semibold">Recent College Sessions</h3>
          </div>
          {sessions.length === 0 ? (
            <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">No attendance sessions yet.</p>
          ) : (
            <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A] text-xs">
              {sessions.slice(0, 10).map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{s.eventTitle}</p>
                    <p className="text-[#5C615C] dark:text-[#A1A69F]">
                      {s.venueName} · Host: {s.organiserName} · Radius {s.radiusMeters}m
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={s.status === 'active' ? 'text-[#16A34A] font-medium' : 'text-[#5C615C]'}>
                      {s.status}
                    </span>
                    {s.status === 'active' &&
                      (s.organiserUid === profile.uid || isFacultyOrAdmin) && (
                        <button
                          type="button"
                          onClick={() => void handleEndSession(s.sessionId)}
                          className="text-[#DC2626] underline"
                        >
                          End
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="cems-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
            <h3 className="text-sm font-semibold">
              {isFacultyOrAdmin ? 'College Attendance Log' : 'My Verified Attendance'}
            </h3>
          </div>
          {(isFacultyOrAdmin ? attendanceRecords : myRecords).length === 0 ? (
            <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">No attendance recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A] text-xs max-h-80 overflow-y-auto">
              {(isFacultyOrAdmin ? attendanceRecords : myRecords).slice(0, 25).map((r) => (
                <div key={r.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {r.studentName} · {r.eventTitle}
                    </p>
                    <p className="text-[#5C615C] dark:text-[#A1A69F] font-mono tabular-nums">
                      {r.distanceMeters}m · ±{r.accuracyMeters}m
                    </p>
                  </div>
                  <span
                    className={`capitalize font-medium ${
                      r.status === 'present'
                        ? 'text-[#16A34A]'
                        : r.status === 'flagged'
                        ? 'text-[#D97706]'
                        : 'text-[#DC2626]'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
