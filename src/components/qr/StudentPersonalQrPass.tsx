import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../../types';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';

export function StudentPersonalQrPass({ student }: { student: UserProfile }) {
  const { showToast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [token, setToken] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [loading, setLoading] = useState(false);

  const issueCredential = useCallback(async () => {
    if (!student.uid || !student.institutionId) return;
    setLoading(true);
    try {
      const resp = await fetch('/api/student-pass/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentUid: student.uid,
          institutionId: student.institutionId,
          studentName: student.fullName,
          studentId: student.studentId || '',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not issue pass credential.');
      const url = await QRCode.toDataURL(data.token, {
        width: 320,
        margin: 2,
        color: { dark: '#1F4A38', light: '#FFFFFF' },
      });
      setQrDataUrl(url);
      setToken(data.token);
      setSecondsLeft(data.ttlSeconds || 180);
    } catch (err) {
      showToast('Pass generation failed', 'error', err instanceof Error ? err.message : 'Server error.');
    } finally {
      setLoading(false);
    }
  }, [student.uid, student.institutionId, student.fullName, student.studentId, showToast]);

  useEffect(() => {
    issueCredential();
  }, [issueCredential]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          issueCredential();
          return 180;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [issueCredential]);

  return (
    <div className="cems-card p-6 space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-4">
        <div>
          <h3 className="text-base font-bold font-display">
            Method B · My Personal Opaque QR Pass
          </h3>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
            Present this QR to an authorized club organizer at check-in. Credential rotates automatically and exposes zero email or raw IDs.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#E9F2ED] dark:bg-[#182B22] text-[#1F4A38] dark:text-[#86C4A6]">
          <ShieldCheck className="w-3.5 h-3.5" />
          HMAC Opaque Token
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="w-60 h-60 rounded-2xl border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white p-3 flex items-center justify-center shrink-0">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Student attendance QR pass" className="w-full h-full object-contain" />
          ) : (
            <div className="text-xs text-[#5C615C]">Generating signed pass...</div>
          )}
        </div>

        <div className="flex-1 space-y-4 w-full">
          <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#111311] border border-[#E5E0D8] dark:border-[#2A2F2A] space-y-1.5 text-xs">
            <p className="font-bold text-sm text-[#1C1E1C] dark:text-[#F2EFE9]">{student.fullName}</p>
            <p className="text-[#5C615C] dark:text-[#A1A69F]">
              {student.institutionName || 'Institution Member'} · ID: {student.studentId || 'Unassigned'}
            </p>
            <p className="text-[#5C615C] dark:text-[#A1A69F]">
              {student.department || 'General'} {student.year ? `· ${student.year}` : ''}
            </p>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#5C615C] dark:text-[#A1A69F]">Credential expires in</span>
            <span className="font-mono font-semibold tabular-nums text-[#C86442] dark:text-[#DF7B57]">
              {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              loading={loading}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={issueCredential}
            >
              Refresh QR Pass
            </Button>
            {token && (
              <Button
                size="sm"
                variant="outline"
                icon={<Copy className="w-3.5 h-3.5" />}
                onClick={() => {
                  navigator.clipboard?.writeText(token);
                  showToast('Pass credential copied', 'info');
                }}
              >
                Copy Credential
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
