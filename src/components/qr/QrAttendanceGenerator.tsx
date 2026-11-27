import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Play, RefreshCw, ShieldCheck, Square, Users } from 'lucide-react';
import { AttendanceRecord, CampusEvent, PracticeSession } from '../../types';
import { updateSessionStatus } from '../../services/firestoreService';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';

export function QrAttendanceGenerator({
  events,
  sessions,
  attendance = [],
}: {
  events: CampusEvent[];
  sessions: PracticeSession[];
  attendance?: AttendanceRecord[];
}) {
  const { showToast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || '');
  const eventSessions = sessions.filter((s) => s.eventId === selectedEventId && s.status !== 'cancelled');
  const [selectedSessionId, setSelectedSessionId] = useState(eventSessions[0]?.id || '');

  const [streaming, setStreaming] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [currentToken, setCurrentToken] = useState('');
  const [tokenHash, setTokenHash] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [loadingToken, setLoadingToken] = useState(false);
  const timerRef = useRef<number | null>(null);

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

  const activeEvent = events.find((e) => e.id === selectedEventId);
  const activeSession = eventSessions.find((s) => s.id === selectedSessionId);
  const livePresentCount = attendance.filter(
    (a) => a.sessionId === selectedSessionId && a.status === 'present'
  ).length;

  const fetchFreshToken = useCallback(async () => {
    if (!activeSession || !activeEvent) return;
    setLoadingToken(true);
    try {
      const resp = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionId: activeEvent.institutionId,
          eventId: activeEvent.id,
          sessionId: activeSession.id,
          gpsLat: activeSession.gpsLat,
          gpsLng: activeSession.gpsLng,
          allowedRadiusMeters: activeSession.allowedRadiusMeters,
          requireGps: Boolean(activeSession.requireGps),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate QR token.');

      const dataUrl = await QRCode.toDataURL(data.token, {
        width: 320,
        margin: 2,
        color: { dark: '#1F4A38', light: '#FFFFFF' },
      });
      setQrDataUrl(dataUrl);
      setCurrentToken(data.token);
      setTokenHash(data.tokenHash);
      setSecondsLeft(data.ttlSeconds || 10);
    } catch (err) {
      showToast('QR generation error', 'error', err instanceof Error ? err.message : 'Unable to reach server.');
      setStreaming(false);
    } finally {
      setLoadingToken(false);
    }
  }, [activeSession, activeEvent, showToast]);

  useEffect(() => {
    if (!streaming) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }

    fetchFreshToken();
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          fetchFreshToken();
          return 10;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [streaming, fetchFreshToken]);

  const handleToggleStream = async () => {
    if (!activeSession) return;
    if (!streaming) {
      if (activeSession.status === 'scheduled') {
        await updateSessionStatus(activeSession, 'active');
      }
      setStreaming(true);
    } else {
      setStreaming(false);
    }
  };

  return (
    <div className="cems-card p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-4">
        <div>
          <h3 className="text-base font-bold font-display">
            Method A · Live 10-Second Rotating QR Broadcaster
          </h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
            Displays an HMAC-signed QR token with a unique nonce that rotates every 10 seconds to block screenshot sharing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeSession && <StatusBadge status={activeSession.status} />}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6] tabular-nums">
            <Users className="w-3.5 h-3.5" />
            {livePresentCount} Present
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium mb-1">1. Select Event</label>
          <select
            value={selectedEventId}
            onChange={(e) => {
              setStreaming(false);
              setSelectedEventId(e.target.value);
            }}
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
          <label className="block text-xs font-medium mb-1">2. Select Session</label>
          <select
            value={selectedSessionId}
            onChange={(e) => {
              setStreaming(false);
              setSelectedSessionId(e.target.value);
            }}
            className="cems-input"
          >
            {eventSessions.length === 0 ? (
              <option value="">No active/scheduled sessions</option>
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

      <div className="flex flex-col lg:flex-row items-center gap-8 pt-2">
        <div className="w-64 h-64 rounded-2xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-[#FAF8F5] dark:bg-[#111311] flex items-center justify-center p-4 shrink-0">
          {streaming && qrDataUrl ? (
            <img src={qrDataUrl} alt="Rotating 10s attendance QR" className="w-full h-full object-contain rounded-lg" />
          ) : (
            <div className="text-center space-y-2 text-[#5C615C] dark:text-[#A1A69F]">
              <ShieldCheck className="w-10 h-10 mx-auto text-[#6E8F7B]" />
              <p className="text-xs font-medium">Click Start Attendance to broadcast live 10s QR</p>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-4 w-full">
          {activeEvent && activeSession && (
            <div className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs space-y-1">
              <p className="font-semibold text-[#1C1E1C] dark:text-[#F2EFE9]">{activeEvent.title}</p>
              <p className="text-[#5C615C] dark:text-[#A1A69F]">
                Session: {activeSession.title} · {activeSession.location} · {activeSession.startTime}–{activeSession.endTime}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              disabled={!activeSession}
              variant={streaming ? 'danger' : 'primary'}
              icon={streaming ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              onClick={handleToggleStream}
            >
              {streaming ? 'Stop Broadcast' : 'Start Attendance'}
            </Button>
            {streaming && (
              <Button
                variant="outline"
                size="sm"
                loading={loadingToken}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={fetchFreshToken}
              >
                Rotate Now
              </Button>
            )}
          </div>

          {streaming && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#5C615C] dark:text-[#A1A69F]">Next 10-second rotation</span>
                  <span className="font-mono font-bold tabular-nums text-[#C86442] dark:text-[#DF7B57]">
                    {secondsLeft}s
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F3EFE9] dark:bg-[#202420] overflow-hidden">
                  <div
                    className="h-full bg-[#1F4A38] dark:bg-[#3E8B6B] transition-all duration-1000"
                    style={{ width: `${Math.min(100, (secondsLeft / 10) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[#5C615C] dark:text-[#A1A69F]">Hash: {tokenHash}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(currentToken);
                      showToast('Token copied', 'info', 'Valid for this 10s window only.');
                    }}
                    className="inline-flex items-center gap-1 text-[#1F4A38] dark:text-[#86C4A6] font-medium hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Token
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
