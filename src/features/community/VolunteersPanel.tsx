import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Plus } from 'lucide-react';
import {
  Club,
  ClubMember,
  EventRecord,
  UserProfile,
  VolunteerShift,
  VolunteerSignup,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  cancelShiftSignupTransaction,
  createVolunteerShift,
  markVolunteerCompleted,
  signupForShiftTransaction,
} from './communityService';

interface VolunteersPanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  shifts: VolunteerShift[];
  signups: VolunteerSignup[];
  onRefresh: () => Promise<void>;
}

export function VolunteersPanel({
  profile,
  clubs,
  memberships,
  events,
  shifts,
  signups,
  onRefresh,
}: VolunteersPanelProps) {
  const { showToast } = useToast();
  const [eventId, setEventId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [slots, setSlots] = useState(5);
  const [hoursAwarded, setHoursAwarded] = useState(2);
  const [busy, setBusy] = useState(false);

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const canManageClub = (clubId: string) => {
    if (isFacultyOrAdmin) return true;
    const club = clubs.find((c) => c.clubId === clubId);
    if (club?.leadUid === profile.uid) return true;
    return memberships.some(
      (m) =>
        m.clubId === clubId &&
        m.uid === profile.uid &&
        m.status === 'active' &&
        (m.permissions.includes('manage_volunteers') || m.permissions.includes('manage_events'))
    );
  };

  const manageableEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.status !== 'cancelled' &&
          ev.status !== 'completed' &&
          canManageClub(ev.clubId)
      ),
    [events, clubs, memberships]
  );

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const ev = manageableEvents.find((item) => item.eventId === eventId) || manageableEvents[0];
    if (!ev) {
      showToast('No manageable event selected.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createVolunteerShift({
        profile,
        event: ev,
        title,
        description,
        slots,
        hoursAwarded,
        startTimeMs: ev.startTimeMs,
        endTimeMs: ev.endTimeMs,
      });
      setTitle('');
      setDescription('');
      showToast('Volunteer shift published.', 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create shift.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cems-card p-6 space-y-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
          <h2 className="text-base font-semibold">Event Volunteer Roster &amp; Shifts</h2>
        </div>
        <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
          Students reserve open volunteer slots transactionally. Organisers verify completion to
          credit co-curricular volunteer hours on the leaderboard and transcript.
        </p>
      </div>

      {manageableEvents.length > 0 && (
        <form onSubmit={(e) => void handleCreateShift(e)} className="cems-card p-6 space-y-4">
          <h3 className="text-sm font-semibold">Create Volunteer Shift</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Event</label>
              <select
                value={eventId || manageableEvents[0]?.eventId || ''}
                onChange={(e) => setEventId(e.target.value)}
                className="cems-input text-xs"
              >
                {manageableEvents.map((ev) => (
                  <option key={ev.eventId} value={ev.eventId}>
                    {ev.title} ({ev.clubName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Slots</label>
              <input
                type="number"
                min={1}
                max={500}
                value={slots}
                onChange={(e) => setSlots(Number(e.target.value))}
                className="cems-input text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Hours Credited</label>
              <input
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={hoursAwarded}
                onChange={(e) => setHoursAwarded(Number(e.target.value))}
                className="cems-input text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Shift Role Title</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Registration Desk & Stage Support"
                className="cems-input text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Responsibilities</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Check attendees in and coordinate speaker seating"
                className="cems-input text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{busy ? 'Creating...' : 'Publish Volunteer Shift'}</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {shifts.length === 0 ? (
          <div className="cems-card p-6 col-span-full text-xs text-[#5C615C] dark:text-[#A1A69F]">
            No volunteer shifts have been published yet.
          </div>
        ) : (
          shifts.map((shift) => {
            const mySignup = signups.find(
              (s) => s.shiftId === shift.shiftId && s.uid === profile.uid
            );
            const shiftRoster = signups.filter(
              (s) => s.shiftId === shift.shiftId && s.status !== 'cancelled'
            );
            const organiser = canManageClub(shift.clubId);

            return (
              <div key={shift.shiftId} className="cems-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{shift.title}</h3>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                      {shift.eventTitle} · {shift.clubName}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums">
                    {shift.filledCount}/{shift.slots} · {shift.hoursAwarded}h
                  </span>
                </div>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">{shift.description}</p>

                <div className="flex flex-wrap items-center gap-2">
                  {(!mySignup || mySignup.status === 'cancelled') && (
                    <button
                      type="button"
                      disabled={busy || shift.filledCount >= shift.slots}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await signupForShiftTransaction(profile, shift);
                          showToast('Signed up for volunteer shift.', 'success');
                          await onRefresh();
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Signup failed.',
                            'error'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1F4A38] dark:bg-[#3E8B6B] text-white text-xs font-medium disabled:opacity-50"
                    >
                      {shift.filledCount >= shift.slots ? 'Shift Full' : 'Volunteer for Shift'}
                    </button>
                  )}

                  {mySignup?.status === 'assigned' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await cancelShiftSignupTransaction(profile, shift.shiftId);
                          showToast('Volunteer signup cancelled.', 'info');
                          await onRefresh();
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Cancel failed.',
                            'error'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-xs font-medium"
                    >
                      Leave Shift
                    </button>
                  )}

                  {mySignup?.status === 'completed' && (
                    <span className="text-xs font-medium text-[#1F4A38] dark:text-[#3E8B6B]">
                      Completed ({mySignup.hoursCredited}h credited)
                    </span>
                  )}
                </div>

                {organiser && shiftRoster.length > 0 && (
                  <div className="pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A] space-y-2">
                    <p className="text-xs font-semibold">Assigned Volunteers</p>
                    {shiftRoster.map((entry) => (
                      <div
                        key={entry.signupId}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span>
                          {entry.studentName} {entry.rollNumber ? `(${entry.rollNumber})` : ''}
                        </span>
                        {entry.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-[#1F4A38] dark:text-[#3E8B6B]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{entry.hoursCredited}h</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await markVolunteerCompleted(
                                  entry,
                                  profile.uid,
                                  shift.hoursAwarded
                                );
                                showToast('Volunteer hours credited.', 'success');
                                await onRefresh();
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Update failed.',
                                  'error'
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-[#1F4A38] text-white text-xs"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
