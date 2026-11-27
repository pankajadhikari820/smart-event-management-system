import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, ScanLine, ShieldAlert } from 'lucide-react';
import { CampusEvent, EventRegistration, PracticeSession, UserProfile } from '../../types';
import { recordAttendance } from '../../services/firestoreService';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';

export function ClubStudentQrScanner({
  organizer,
  events,
  sessions,
  registrations,
}: {
  organizer: UserProfile;
  events: CampusEvent[];
  sessions: PracticeSession[];
  registrations: EventRegistration[];
}) {
  const { showToast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || '');
  const eventSessions = sessions.filter((s) => s.eventId === selectedEventId && s.status !== 'cancelled');
  const [selectedSessionId, setSelectedSessionId] = useState(eventSessions[0]?.id || '');
  const [manualPassToken, setManualPassToken] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [lastResult, setLastResult] = useState<{ ok: boolean; title: string; detail: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (events.length > 0 && !events.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    if (eventSessions.length > 0 && !eventSessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(eventSessions[0].id);
    }
  }, [eventSessions, selectedSessionId]);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const verifyStudentQrPass = async (rawToken: string) => {
    const trimmed = rawToken.trim();
    const targetEvent = events.find((e) => e.id === selectedEventId);
    const targetSession = eventSessions.find((s) => s.id === selectedSessionId);
    if (!trimmed || !targetEvent || !targetSession || busyRef.current) return;

    busyRef.current = true;
    setVerifying(true);
    setLastResult(null);

    try {
      const resp = await fetch('/api/student-pass/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: trimmed,
          institutionId: targetEvent.institutionId,
          eventId: targetEvent.id,
          sessionId: targetSession.id,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.valid) {
        throw new Error(data.error || 'Invalid or expired student QR pass.');
      }

      const confirmedReg = registrations.find(
        (r) =>
          r.eventId === targetEvent.id &&
          r.userId === data.studentUid &&
          r.status === 'confirmed'
      );

      if (!confirmedReg) {
        throw new Error(`${data.studentName} does not hold a confirmed registration for "${targetEvent.title}".`);
      }

      await recordAttendance({
        session: targetSession,
        studentUid: data.studentUid,
        studentName: data.studentName,
        studentId: data.studentId,
        status: 'present',
        verificationMethod: 'student_qr_scan',
        qrTokenHash: data.tokenHash,
        actor: organizer,
      });

      setLastResult({
        ok: true,
        title: `Checked In: ${data.studentName}`,
        detail: `${targetSession.title} · Seat #${confirmedReg.seatNumber}`,
      });
      setManualPassToken('');
      showToast('Student Checked In', 'success', `${data.studentName} marked present.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to scan student pass.';
      setLastResult({ ok: false, title: 'Check-In Rejected', detail: msg });
      showToast('Check-in rejected', 'error', msg);
    } finally {
      setVerifying(false);
      busyRef.current = false;
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
        const scanTick = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded && decoded.data) {
                verifyStudentQrPass(decoded.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanTick);
        };
        rafRef.current = requestAnimationFrame(scanTick);
      }, 100);
    } catch {
      showToast('Camera unavailable', 'warning', 'Paste the student QR credential manually.');
      setCameraActive(false);
    }
  };

  return (
    <div className="cems-card p-6 space-y-5">
      <div>
        <h3 className="text-base font-bold font-display">
          Method B · Scan Student Personal QR Pass
        </h3>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
          Select the active event and session, then scan each student&apos;s opaque My QR Pass to verify registration and mark attendance.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium mb-1">Event</label>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="cems-input"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Session</label>
          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="cems-input"
          >
            {eventSessions.length === 0 ? (
              <option value="">No sessions available</option>
            ) : (
              eventSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.sessionDate})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="space-y-3">
          <div className="aspect-video w-full rounded-xl overflow-hidden bg-[#111311] border border-[#2A2F2A] flex items-center justify-center">
            {cameraActive ? (
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            ) : (
              <div className="text-center text-[#A1A69F] p-4 space-y-2">
                <ScanLine className="w-8 h-8 mx-auto opacity-80" />
                <p className="text-xs">Scanner camera idle</p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <Button
            variant={cameraActive ? 'danger' : 'primary'}
            onClick={cameraActive ? stopCamera : startCamera}
            disabled={!selectedSessionId}
            icon={cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            className="w-full"
          >
            {cameraActive ? 'Stop Student Scanner' : 'Open Student QR Scanner'}
          </Button>
        </div>

        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyStudentQrPass(manualPassToken);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-medium">Or Paste Student Pass Credential</label>
            <textarea
              rows={3}
              value={manualPassToken}
              onChange={(e) => setManualPassToken(e.target.value)}
              placeholder="CEMSPASS.eyJqdGki..."
              className="cems-input font-mono text-xs"
            />
            <Button
              type="submit"
              loading={verifying}
              disabled={!manualPassToken.trim() || !selectedSessionId}
              className="w-full"
            >
              Verify Student &amp; Mark Present
            </Button>
          </form>

          {lastResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                lastResult.ok
                  ? 'bg-[#E9F2ED] dark:bg-[#182B22] border-[#C6DDD0] dark:border-[#284738] text-[#1F4A38] dark:text-[#86C4A6]'
                  : 'bg-[#FBECEB] dark:bg-[#311716] border-[#EFC3BF] dark:border-[#4F2523] text-[#9E2A22] dark:text-[#E98A84]'
              }`}
            >
              {lastResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">{lastResult.title}</p>
                <p className="opacity-85 mt-0.5">{lastResult.detail}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
