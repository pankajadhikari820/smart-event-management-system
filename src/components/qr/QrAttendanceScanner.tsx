import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, CheckCircle2, MapPin, QrCode, ShieldAlert } from 'lucide-react';
import { CampusEvent, EventRegistration, PracticeSession, UserProfile } from '../../types';
import { recordAttendance } from '../../services/firestoreService';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';

export function QrAttendanceScanner({
  student,
  events,
  sessions,
  registrations,
}: {
  student: UserProfile;
  events: CampusEvent[];
  sessions: PracticeSession[];
  registrations: EventRegistration[];
}) {
  const { showToast } = useToast();
  const [manualToken, setManualToken] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<{
    valid: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const processingScanRef = useRef(false);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const getGpsPosition = (): Promise<{ lat: number; lng: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 4500 }
      );
    });
  };

  const verifyAndCommitToken = async (rawToken: string) => {
    const trimmed = rawToken.trim();
    if (!trimmed || processingScanRef.current) return;
    processingScanRef.current = true;
    setVerifying(true);
    setLastOutcome(null);

    try {
      const gps = await getGpsPosition();
      const resp = await fetch('/api/qr/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: trimmed,
          institutionId: student.institutionId,
          studentUid: student.uid,
          studentLat: gps?.lat,
          studentLng: gps?.lng,
        }),
      });
      const result = await resp.json();
      if (!resp.ok) throw new Error(result.error || 'Verification service error.');

      if (!result.eventId || !result.sessionId) {
        setLastOutcome({
          valid: false,
          message: 'Unrecognized QR token',
          detail: result.flagReason || 'Token could not be mapped to an active session.',
        });
        return;
      }

      const matchedSession = sessions.find((s) => s.id === result.sessionId);
      const matchedEvent = events.find((e) => e.id === result.eventId);
      const isRegistered = registrations.some(
        (r) => r.eventId === result.eventId && r.status === 'confirmed'
      );

      if (!matchedSession || !matchedEvent) {
        setLastOutcome({
          valid: false,
          message: 'Session not found in your institution',
          detail: 'Ensure you are scanning a session inside your institution.',
        });
        return;
      }

      if (!isRegistered) {
        setLastOutcome({
          valid: false,
          message: 'Registration required',
          detail: `Register for "${matchedEvent.title}" with a confirmed seat before checking in.`,
        });
        return;
      }

      if (result.valid) {
        await recordAttendance({
          session: matchedSession,
          studentUid: student.uid,
          studentName: student.fullName,
          studentId: student.studentId,
          status: 'present',
          verificationMethod: 'rotating_qr',
          distanceMeters: result.distanceMeters || 0,
          qrTokenHash: result.tokenHash,
          actor: student,
        });
        setLastOutcome({
          valid: true,
          message: `Present recorded for ${matchedSession.title}`,
          detail: `Verified within 10s QR window.`,
        });
        showToast('Attendance Marked Present', 'success', matchedSession.title);
        stopCamera();
      } else {
        if (result.flagReason !== 'DUPLICATE_SESSION_ATTENDANCE') {
          await recordAttendance({
            session: matchedSession,
            studentUid: student.uid,
            studentName: student.fullName,
            studentId: student.studentId,
            status: 'flagged',
            verificationMethod: 'rotating_qr',
            flagReason: result.flagReason,
            distanceMeters: result.distanceMeters || 0,
            qrTokenHash: result.tokenHash,
            actor: student,
          });
        }
        setLastOutcome({
          valid: false,
          message: 'Scan flagged for review',
          detail: result.flagReason,
        });
        showToast('Scan Flagged', 'warning', result.flagReason);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to verify QR.';
      setLastOutcome({ valid: false, message: 'Verification failed', detail: msg });
      showToast('Verification failed', 'error', msg);
    } finally {
      setVerifying(false);
      processingScanRef.current = false;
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
                verifyAndCommitToken(decoded.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanTick);
        };
        rafRef.current = requestAnimationFrame(scanTick);
      }, 100);
    } catch {
      showToast('Camera unavailable', 'warning', 'Use the manual QR token verification box below.');
      setCameraActive(false);
    }
  };

  return (
    <div className="cems-card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold font-display">
            Scan Club Rotating QR (Method A)
          </h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
            Scan the club&apos;s 10-second rotating QR displayed on screen to mark attendance instantly.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#5C615C] dark:text-[#A1A69F]">
          <MapPin className="w-3.5 h-3.5 text-[#1F4A38] dark:text-[#86C4A6]" />
          Optional GPS check
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div className="space-y-3">
          <div className="aspect-video w-full rounded-xl overflow-hidden bg-[#111311] border border-[#2A2F2A] flex items-center justify-center relative">
            {cameraActive ? (
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            ) : (
              <div className="text-center text-[#A1A69F] p-4 space-y-2">
                <QrCode className="w-8 h-8 mx-auto opacity-80" />
                <p className="text-xs">Camera preview inactive</p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <Button
            variant={cameraActive ? 'danger' : 'primary'}
            onClick={cameraActive ? stopCamera : startCamera}
            icon={cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            className="w-full"
          >
            {cameraActive ? 'Stop Camera Scanner' : 'Open Camera QR Scanner'}
          </Button>
        </div>

        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyAndCommitToken(manualToken);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-medium">
              Or Paste Rotating QR Token
            </label>
            <textarea
              rows={3}
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="CEMSQR.eyJqdGki..."
              className="cems-input font-mono text-xs"
            />
            <Button type="submit" loading={verifying} disabled={!manualToken.trim()} className="w-full">
              Verify &amp; Record Attendance
            </Button>
          </form>

          {lastOutcome && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                lastOutcome.valid
                  ? 'bg-[#E9F2ED] dark:bg-[#182B22] border-[#C6DDD0] dark:border-[#284738] text-[#1F4A38] dark:text-[#86C4A6]'
                  : 'bg-[#FBF0EC] dark:bg-[#331C18] border-[#F0C8BA] dark:border-[#522B24] text-[#9A4B2C] dark:text-[#EAA082]'
              }`}
            >
              {lastOutcome.valid ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">{lastOutcome.message}</p>
                {lastOutcome.detail && <p className="opacity-85 mt-0.5">{lastOutcome.detail}</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
