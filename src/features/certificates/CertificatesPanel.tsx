import React, { useMemo, useState } from 'react';
import { Award, Download, ExternalLink, FileText, ShieldCheck } from 'lucide-react';
import {
  AttendanceRecord,
  CertificateRecord,
  EventRecord,
  EventRegistration,
  UserProfile,
  VolunteerSignup,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import { fetchEventRegistrations } from '../events/eventService';
import {
  computeEligibleCandidates,
  downloadCertificatePdf,
  downloadTranscriptPdf,
  EligibleCandidate,
  issueCertificatesBatch,
  toggleCertificateStatus,
  updateEventCertificateRules,
} from './certificateService';

interface CertificatesPanelProps {
  profile: UserProfile;
  collegeName: string;
  events: EventRecord[];
  attendanceRecords: AttendanceRecord[];
  certificates: CertificateRecord[];
  volunteerSignups: VolunteerSignup[];
  onRefresh: () => Promise<void>;
  onCertificatesIssued?: (eventTitle: string, recipientUids: string[]) => Promise<void>;
  onOpenPublicVerify: (code: string) => void;
}

export function CertificatesPanel({
  profile,
  collegeName,
  events,
  attendanceRecords,
  certificates,
  volunteerSignups,
  onRefresh,
  onCertificatesIssued,
  onOpenPublicVerify,
}: CertificatesPanelProps) {
  const { showToast } = useToast();
  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const [selectedEventId, setSelectedEventId] = useState('');
  const [requireAtt, setRequireAtt] = useState(true);
  const [minHours, setMinHours] = useState(2);
  const [roleLabel, setRoleLabel] = useState('Participant');
  const [candidates, setCandidates] = useState<EligibleCandidate[]>([]);
  const [loadedEventId, setLoadedEventId] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedEvent = useMemo(
    () => events.find((e) => e.eventId === selectedEventId) || null,
    [events, selectedEventId]
  );

  const myCerts = useMemo(
    () => certificates.filter((c) => c.uid === profile.uid),
    [certificates, profile.uid]
  );

  const myAttendedCount = useMemo(
    () => attendanceRecords.filter((a) => a.uid === profile.uid && a.status === 'present').length,
    [attendanceRecords, profile.uid]
  );

  const myVolunteerHours = useMemo(
    () =>
      volunteerSignups
        .filter((v) => v.uid === profile.uid && v.status === 'completed')
        .reduce((sum, v) => sum + (v.hoursCredited || 0), 0),
    [volunteerSignups, profile.uid]
  );

  const handleSelectEvent = async (eventId: string) => {
    setSelectedEventId(eventId);
    const ev = events.find((e) => e.eventId === eventId);
    if (!ev) {
      setCandidates([]);
      setLoadedEventId('');
      return;
    }
    setRequireAtt(ev.requireAttendanceForCert);
    setMinHours(ev.minCertHours);
    setBusy(true);
    try {
      const regs: EventRegistration[] = await fetchEventRegistrations(ev.institutionId, ev.eventId);
      setCandidates(computeEligibleCandidates(ev, regs, attendanceRecords, certificates));
      setLoadedEventId(ev.eventId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to evaluate eligibility.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setBusy(true);
    try {
      await updateEventCertificateRules({
        eventId: selectedEvent.eventId,
        requireAttendanceForCert: requireAtt,
        minCertHours: minHours,
      });
      await onRefresh();
      await handleSelectEvent(selectedEvent.eventId);
      showToast('Certificate eligibility rules updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update rules.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueBatch = async (targets: EligibleCandidate[]) => {
    if (!selectedEvent) return;
    setBusy(true);
    try {
      const issued = await issueCertificatesBatch({
        facultyProfile: profile,
        collegeName,
        event: selectedEvent,
        candidates: targets,
        roleLabel,
        hoursAwarded: minHours,
      });
      if (issued.length === 0) {
        showToast('All selected eligible students already have certificates.', 'info');
      } else {
        showToast(`Issued ${issued.length} verified certificate(s).`, 'success');
        if (onCertificatesIssued) {
          await onCertificatesIssued(
            selectedEvent.title,
            issued.map((i) => i.uid)
          );
        }
      }
      await onRefresh();
      await handleSelectEvent(selectedEvent.eventId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Certificate issuance failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRevoke = async (cert: CertificateRecord) => {
    setBusy(true);
    try {
      const next = cert.status === 'valid' ? 'revoked' : 'valid';
      await toggleCertificateStatus(
        cert,
        next,
        next === 'revoked' ? 'Revoked after faculty review' : ''
      );
      showToast(`Certificate ${next === 'revoked' ? 'revoked' : 'restored'}.`, 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status change failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Certificates &amp; Co-Curricular Transcript</h2>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Only Faculty Coordinators and College Admins can issue or revoke certificates. Every
            certificate creates a PII-free verification code for employers and auditors.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadTranscriptPdf({
              profile,
              collegeName,
              certificates: myCerts,
              attendedCount: myAttendedCount,
              volunteerHours: myVolunteerHours,
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Download Transcript PDF</span>
        </button>
      </div>

      {/* Student / Personal Certificates */}
      <div className="cems-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">My Verified Certificates ({myCerts.length})</h3>
          <span className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
            {myAttendedCount} verified attendances · {myVolunteerHours} volunteer hrs
          </span>
        </div>

        {myCerts.length === 0 ? (
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            You do not have any issued certificates yet. Attend approved events and check in via
            QR to qualify.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myCerts.map((cert) => (
              <div
                key={cert.certificateId}
                className="p-4 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">{cert.eventTitle}</h4>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                      {cert.clubName} · {cert.roleLabel} · {cert.hoursAwarded}h
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      cert.status === 'valid'
                        ? 'text-[#1F4A38] dark:text-[#3E8B6B]'
                        : 'text-[#DC2626]'
                    }`}
                  >
                    {cert.status === 'valid' ? 'Valid' : 'Revoked'}
                  </span>
                </div>
                <p className="text-xs font-mono text-[#5C615C] dark:text-[#A1A69F]">
                  Code: {cert.verificationCode}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={cert.status !== 'valid'}
                    onClick={() => void downloadCertificatePdf(cert)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4A38] dark:bg-[#3E8B6B] text-white text-xs font-medium disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPublicVerify(cert.verificationCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Verify</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Faculty / Admin Certificate Rule Builder & Issuance */}
      {isFacultyOrAdmin && (
        <div className="cems-card p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <h3 className="text-sm font-semibold">Faculty Rule Builder &amp; Issuance</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium mb-1">Select Event</label>
              <select
                value={selectedEventId}
                onChange={(e) => void handleSelectEvent(e.target.value)}
                className="cems-input text-xs"
              >
                <option value="">Choose an event...</option>
                {events.map((ev) => (
                  <option key={ev.eventId} value={ev.eventId}>
                    {ev.title} ({ev.clubName} · {ev.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Certificate Role Label</label>
              <input
                type="text"
                value={roleLabel}
                maxLength={60}
                onChange={(e) => setRoleLabel(e.target.value)}
                className="cems-input text-xs"
              />
            </div>
          </div>

          {selectedEvent && (
            <form
              onSubmit={(e) => void handleSaveRules(e)}
              className="p-4 rounded-xl border border-[#E5E0D8] dark:border-[#2A2F2A] flex flex-wrap items-end gap-4"
            >
              <label className="flex items-center gap-2 text-xs font-medium min-h-[38px]">
                <input
                  type="checkbox"
                  checked={requireAtt}
                  onChange={(e) => setRequireAtt(e.target.checked)}
                />
                <span>Require verified QR attendance (&quot;present&quot;)</span>
              </label>
              <div>
                <label className="block text-xs font-medium mb-1">Credited Hours</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={0.5}
                  value={minHours}
                  onChange={(e) => setMinHours(Number(e.target.value))}
                  className="cems-input text-xs w-28"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-xs font-medium min-h-[38px]"
              >
                Save Rule
              </button>
            </form>
          )}

          {loadedEventId && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">
                  Eligible Confirmed Students ({candidates.length})
                </p>
                <button
                  type="button"
                  disabled={busy || candidates.every((c) => c.alreadyIssued)}
                  onClick={() => void handleIssueBatch(candidates)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1F4A38] dark:bg-[#3E8B6B] text-white text-xs font-medium disabled:opacity-50"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Issue All Eligible</span>
                </button>
              </div>

              {candidates.length === 0 ? (
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                  No confirmed registrations satisfy the current certificate rule yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#E5E0D8] dark:border-[#2A2F2A] rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                      <tr>
                        <th className="px-3 py-2 font-medium">Student</th>
                        <th className="px-3 py-2 font-medium">Attendance</th>
                        <th className="px-3 py-2 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                      {candidates.map((c) => (
                        <tr key={c.uid}>
                          <td className="px-3 py-2">
                            {c.studentName} {c.rollNumber ? `(${c.rollNumber})` : ''}
                          </td>
                          <td className="px-3 py-2">{c.attendanceStatus}</td>
                          <td className="px-3 py-2">
                            {c.alreadyIssued ? (
                              <span className="text-[#1F4A38] dark:text-[#3E8B6B] font-medium">
                                Issued
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleIssueBatch([c])}
                                className="px-2.5 py-1 rounded bg-[#1F4A38] text-white text-xs"
                              >
                                Issue
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {certificates.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
              <h4 className="text-xs font-semibold">Issued College Certificates ({certificates.length})</h4>
              <div className="overflow-x-auto border border-[#E5E0D8] dark:border-[#2A2F2A] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] dark:bg-[#111311] border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Student</th>
                      <th className="px-3 py-2 font-medium">Event</th>
                      <th className="px-3 py-2 font-medium">Code</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
                    {certificates.slice(0, 40).map((cert) => (
                      <tr key={cert.certificateId}>
                        <td className="px-3 py-2">{cert.studentName}</td>
                        <td className="px-3 py-2">{cert.eventTitle}</td>
                        <td className="px-3 py-2 font-mono">{cert.verificationCode}</td>
                        <td className="px-3 py-2">{cert.status}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleRevoke(cert)}
                            className="text-xs font-medium text-[#DC2626] hover:underline"
                          >
                            {cert.status === 'valid' ? 'Revoke' : 'Restore'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
