import React, { useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { IntervalTree } from '../../dsa';
import { Club, EventRecord, UserProfile } from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import { createEventRecord } from './eventService';

interface EventEditorModalProps {
  profile: UserProfile;
  manageableClubs: Club[];
  existingEvents: EventRecord[];
  onClose: () => void;
  onCreated: (title: string, status: 'draft' | 'pending_approval' | 'published') => Promise<void>;
}

function defaultDateTimeLocal(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function EventEditorModal({
  profile,
  manageableClubs,
  existingEvents,
  onClose,
  onCreated,
}: EventEditorModalProps) {
  const { showToast } = useToast();
  const [clubId, setClubId] = useState(manageableClubs[0]?.clubId || '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Workshop');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [startStr, setStartStr] = useState(() => defaultDateTimeLocal(24));
  const [endStr, setEndStr] = useState(() => defaultDateTimeLocal(26));
  const [capacity, setCapacity] = useState(80);
  const [volunteerSlots, setVolunteerSlots] = useState(5);
  const [requireAttendanceForCert, setRequireAttendanceForCert] = useState(true);
  const [minCertHours, setMinCertHours] = useState(1);
  const [saving, setSaving] = useState(false);

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const venueClashes = useMemo(() => {
    const cleanVenue = venue.trim().toLowerCase();
    const startMs = new Date(startStr).getTime();
    const endMs = new Date(endStr).getTime();
    if (!cleanVenue || Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return [];
    }

    const tree = new IntervalTree<EventRecord>();
    for (const ev of existingEvents) {
      if (
        ev.status !== 'cancelled' &&
        ev.venue.trim().toLowerCase() === cleanVenue
      ) {
        tree.insert({
          id: ev.eventId,
          startMs: ev.startTimeMs,
          endMs: ev.endTimeMs,
          meta: ev,
        });
      }
    }
    return tree.findOverlaps({ startMs, endMs });
  }, [endStr, existingEvents, startStr, venue]);

  const submitWithStatus = async (initialStatus: 'draft' | 'pending_approval' | 'published') => {
    const selectedClub = manageableClubs.find((c) => c.clubId === clubId);
    if (!selectedClub) {
      showToast('Select an active club first.', 'error');
      return;
    }
    const startTimeMs = new Date(startStr).getTime();
    const endTimeMs = new Date(endStr).getTime();
    if (Number.isNaN(startTimeMs) || Number.isNaN(endTimeMs) || endTimeMs <= startTimeMs) {
      showToast('End time must be after start time.', 'error');
      return;
    }

    setSaving(true);
    try {
      await createEventRecord({
        profile,
        club: selectedClub,
        title,
        description,
        category,
        venue,
        startTimeMs,
        endTimeMs,
        capacity,
        volunteerSlots,
        requireAttendanceForCert,
        minCertHours,
        initialStatus,
      });
      showToast(`Event "${title.trim()}" saved.`, 'success');
      await onCreated(title.trim(), initialStatus);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save event.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="cems-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between">
          <h3 className="text-base font-semibold">Create Campus Event</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitWithStatus(isFacultyOrAdmin ? 'published' : 'pending_approval');
          }}
          className="overflow-y-auto p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Host Club</label>
              <select
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                className="cems-input"
              >
                {manageableClubs.map((c) => (
                  <option key={c.clubId} value={c.clubId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Hackathon, Seminar, Cultural..."
                className="cems-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Event Title</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Campus Systems Design Workshop"
                className="cems-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Venue / Hall</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g. Main Auditorium"
                className="cems-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Start Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                className="cems-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                className="cems-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Seat Capacity</label>
              <input
                type="number"
                min={1}
                max={50000}
                required
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="cems-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Volunteer Slots</label>
              <input
                type="number"
                min={0}
                max={500}
                value={volunteerSlots}
                onChange={(e) => setVolunteerSlots(Number(e.target.value))}
                className="cems-input tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="cems-input"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={requireAttendanceForCert}
                  onChange={(e) => setRequireAttendanceForCert(e.target.checked)}
                />
                <span>Require verified QR attendance for certificate</span>
              </label>
              <div className="flex items-center gap-2 text-xs">
                <span>Certificate Credit Hours:</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={0.5}
                  value={minCertHours}
                  onChange={(e) => setMinCertHours(Number(e.target.value))}
                  className="cems-input w-20 py-1 text-xs tabular-nums"
                />
              </div>
            </div>
          </div>

          {venueClashes.length > 0 && (
            <div className="p-3 rounded-lg border border-[#D97706] bg-amber-50 dark:bg-amber-950/30 text-xs text-[#92400E] dark:text-[#FCD34D] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Venue Clash Warning (Interval Tree)</p>
                <p>
                  {venue} overlaps with:{' '}
                  {venueClashes.map((c) => c.meta?.title || c.id).join(', ')}. Consider shifting the
                  time window or hall.
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitWithStatus('draft')}
              className="px-4 py-2 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium min-h-[40px]"
            >
              Save Draft
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
            >
              {saving
                ? 'Saving...'
                : isFacultyOrAdmin
                ? 'Publish Event'
                : 'Submit for Faculty Approval'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
