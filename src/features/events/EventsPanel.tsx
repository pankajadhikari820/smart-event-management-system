import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  List,
  Plus,
  Search,
  Share2,
} from 'lucide-react';
import { IntervalTree, MinHeap, Trie } from '../../dsa';
import {
  Club,
  ClubMember,
  EVENT_STATUS_LABELS,
  EventRecord,
  EventRegistration,
  EventStatus,
  UserProfile,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  cancelRegistrationWithWaitlistPromotion,
  fetchEventRegistrations,
  registerForEventTransaction,
  transitionEventStatus,
} from './eventService';
import { EventEditorModal } from './EventEditorModal';

interface EventsPanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  events: EventRecord[];
  myRegistrations: EventRegistration[];
  onRefresh: () => Promise<void>;
  onEventLifecycle?: (payload: {
    kind: 'created' | 'published' | 'registered' | 'waitlist_promoted';
    eventTitle: string;
    targetUid?: string;
    extraInfo?: string;
  }) => Promise<void>;
}

export function EventsPanel({
  profile,
  clubs,
  memberships,
  events,
  myRegistrations,
  onRefresh,
  onEventLifecycle,
}: EventsPanelProps) {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inspectEvent, setInspectEvent] = useState<EventRecord | null>(null);
  const [eventRegs, setEventRegs] = useState<EventRegistration[]>([]);

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const manageableClubs = useMemo(() => {
    return clubs.filter((c) => {
      if (c.status !== 'active') return false;
      if (isFacultyOrAdmin || c.leadUid === profile.uid) return true;
      return memberships.some(
        (m) =>
          m.clubId === c.clubId &&
          m.uid === profile.uid &&
          m.status === 'active' &&
          m.permissions.includes('manage_events')
      );
    });
  }, [clubs, isFacultyOrAdmin, memberships, profile.uid]);

  const myRegByEvent = useMemo(() => {
    const map = new Map<string, EventRegistration>();
    for (const r of myRegistrations) {
      map.set(r.eventId, r);
    }
    return map;
  }, [myRegistrations]);

  const studentIntervalTree = useMemo(() => {
    const tree = new IntervalTree<EventRecord>();
    for (const ev of events) {
      const reg = myRegByEvent.get(ev.eventId);
      if (reg && (reg.status === 'confirmed' || reg.status === 'waitlisted')) {
        tree.insert({
          id: ev.eventId,
          startMs: ev.startTimeMs,
          endMs: ev.endTimeMs,
          meta: ev,
        });
      }
    }
    return tree;
  }, [events, myRegByEvent]);

  const filteredEvents = useMemo(() => {
    let base = events;
    if (search.trim()) {
      const trie = new Trie<EventRecord>();
      for (const ev of events) {
        trie.insert(ev.title, ev);
        trie.insert(ev.clubName, ev);
        trie.insert(ev.venue, ev);
      }
      const seen = new Set<string>();
      base = trie.searchPrefix(search, 60).filter((ev) => {
        if (seen.has(ev.eventId)) return false;
        seen.add(ev.eventId);
        return true;
      });
    }
    return base.filter((ev) => (statusFilter === 'all' ? true : ev.status === statusFilter));
  }, [events, search, statusFilter]);

  const handleRegister = async (ev: EventRecord) => {
    setBusyId(ev.id);
    try {
      const outcome = await registerForEventTransaction(ev, profile);
      showToast(
        outcome === 'confirmed'
          ? `Registered for ${ev.title}.`
          : `Event full — added to waitlist for ${ev.title}.`,
        'success'
      );
      if (onEventLifecycle) {
        await onEventLifecycle({
          kind: 'registered',
          eventTitle: ev.title,
          targetUid: profile.uid,
          extraInfo: outcome,
        });
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Registration failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelRegistration = async (ev: EventRecord) => {
    setBusyId(ev.id);
    try {
      const res = await cancelRegistrationWithWaitlistPromotion(ev, profile);
      showToast(
        res.promotedStudentName
          ? `Registration cancelled. Promoted ${res.promotedStudentName} from waitlist.`
          : 'Registration cancelled.',
        'info'
      );
      if (res.promotedStudentUid && onEventLifecycle) {
        await onEventLifecycle({
          kind: 'waitlist_promoted',
          eventTitle: ev.title,
          targetUid: res.promotedStudentUid,
        });
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusTransition = async (ev: EventRecord, next: EventStatus) => {
    setBusyId(ev.id);
    try {
      await transitionEventStatus(ev, next, profile.uid);
      showToast(`Event updated to ${EVENT_STATUS_LABELS[next]}.`, 'success');
      if (next === 'published' && onEventLifecycle) {
        await onEventLifecycle({ kind: 'published', eventTitle: ev.title });
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openRoster = async (ev: EventRecord) => {
    setInspectEvent(ev);
    try {
      const regs = await fetchEventRegistrations(ev.institutionId, ev.eventId);
      setEventRegs(regs);
    } catch {
      setEventRegs([]);
    }
  };

  const waitlistOrdered = useMemo(() => {
    const heap = new MinHeap<EventRegistration>((a, b) => a.waitlistPosition - b.waitlistPosition);
    for (const r of eventRegs) {
      if (r.status === 'waitlisted') heap.push(r);
    }
    return heap.toSortedArray();
  }, [eventRegs]);

  const calendarGroups = useMemo(() => {
    const groups = new Map<string, EventRecord[]>();
    for (const ev of filteredEvents) {
      const key = new Date(ev.startTimeMs).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const list = groups.get(key) || [];
      list.push(ev);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [filteredEvents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Campus Events &amp; Registrations</h2>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Interval-tree timetable clash detection, atomic seat counts, and Min-Heap waitlist promotion.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                viewMode === 'list' ? 'bg-white dark:bg-[#181B18] shadow-sm' : 'text-[#5C615C]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                viewMode === 'calendar' ? 'bg-white dark:bg-[#181B18] shadow-sm' : 'text-[#5C615C]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          {manageableClubs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New Event</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F3EFE9] dark:bg-[#202420] w-fit">
          {(['all', 'published', 'ongoing', 'pending_approval', 'draft', 'completed'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#181B18] text-[#1C1E1C] dark:text-[#F2EFE9] shadow-sm'
                    : 'text-[#5C615C] dark:text-[#A1A69F]'
                }`}
              >
                {st === 'all' ? 'All' : EVENT_STATUS_LABELS[st]}
              </button>
            )
          )}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-[#5C615C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Trie search events, clubs, venues..."
            className="cems-input pl-9 text-xs"
          />
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="cems-card p-8 text-center space-y-2">
          <p className="text-sm font-medium">No events match this view.</p>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Active clubs can create events for Faculty Coordinator approval.
          </p>
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="space-y-4">
          {calendarGroups.map(([dayLabel, dayEvents]) => (
            <div key={dayLabel} className="cems-card p-5 space-y-3">
              <h3 className="text-sm font-semibold border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-2">
                {dayLabel}
              </h3>
              <div className="space-y-2">
                {dayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs py-1.5"
                  >
                    <div>
                      <span className="font-semibold">{ev.title}</span>{' '}
                      <span className="text-[#5C615C] dark:text-[#A1A69F]">
                        · {ev.clubName} · {ev.venue}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[#5C615C] dark:text-[#A1A69F]">
                      {new Date(ev.startTimeMs).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(ev.endTimeMs).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {ev.registeredCount}/{ev.capacity}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((ev) => {
            const myReg = myRegByEvent.get(ev.eventId);
            const isRegistered = myReg && myReg.status !== 'cancelled';
            const clashes =
              !isRegistered && (ev.status === 'published' || ev.status === 'ongoing')
                ? studentIntervalTree.findOverlaps({
                    startMs: ev.startTimeMs,
                    endMs: ev.endTimeMs,
                    ignoreId: ev.eventId,
                  })
                : [];
            const canEditEvent = manageableClubs.some((c) => c.clubId === ev.clubId);
            const shareText = encodeURIComponent(
              `${ev.title} (${ev.clubName}) on ${new Date(ev.startTimeMs).toLocaleString()} at ${ev.venue}. Register via CEMS!`
            );

            return (
              <div key={ev.id} className="cems-card p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold">{ev.title}</h3>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                      {ev.clubName} · {ev.category} · {ev.venue} ·{' '}
                      {new Date(ev.startTimeMs).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}{' '}
                      · Seats: {ev.registeredCount}/{ev.capacity}
                      {ev.waitlistCount > 0 ? ` · Waitlist: ${ev.waitlistCount}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#1F4A38] dark:text-[#3E8B6B] shrink-0">
                    {EVENT_STATUS_LABELS[ev.status]}
                  </span>
                </div>

                <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  {ev.description}
                </p>

                {clashes.length > 0 && (
                  <div className="p-2.5 rounded-lg border border-[#D97706] bg-amber-50 dark:bg-amber-950/30 text-xs text-[#92400E] dark:text-[#FCD34D] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Timetable clash with your registered event:{' '}
                      {clashes.map((c) => c.meta?.title || c.id).join(', ')}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
                  {(ev.status === 'published' || ev.status === 'ongoing') && !isRegistered && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => void handleRegister(ev)}
                      className="px-3.5 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[38px]"
                    >
                      {ev.registeredCount < ev.capacity ? 'Register Now' : 'Join Waitlist'}
                    </button>
                  )}

                  {isRegistered && (
                    <>
                      <span className="text-xs font-semibold text-[#16A34A]">
                        {myReg.status === 'confirmed'
                          ? 'Seat Confirmed'
                          : 'On Priority Waitlist'}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => void handleCancelRegistration(ev)}
                        className="px-3 py-1.5 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium"
                      >
                        Cancel Registration
                      </button>
                    </>
                  )}

                  {canEditEvent && ev.status === 'draft' && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => void handleStatusTransition(ev, 'pending_approval')}
                      className="px-3 py-1.5 rounded-lg border border-[#1F4A38] dark:border-[#3E8B6B] text-xs font-medium"
                    >
                      Submit for Approval
                    </button>
                  )}

                  {isFacultyOrAdmin && ev.status === 'pending_approval' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => void handleStatusTransition(ev, 'published')}
                        className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
                      >
                        Approve &amp; Publish
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => void handleStatusTransition(ev, 'draft')}
                        className="px-3 py-1.5 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium"
                      >
                        Return to Draft
                      </button>
                    </>
                  )}

                  {canEditEvent && ev.status === 'published' && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => void handleStatusTransition(ev, 'ongoing')}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium"
                    >
                      Mark Ongoing
                    </button>
                  )}

                  {canEditEvent && ev.status === 'ongoing' && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => void handleStatusTransition(ev, 'completed')}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium"
                    >
                      Complete Event
                    </button>
                  )}

                  {(canEditEvent || isFacultyOrAdmin) && (
                    <button
                      type="button"
                      onClick={() => void openRoster(ev)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium"
                    >
                      Registrations &amp; Waitlist
                    </button>
                  )}

                  {ev.status === 'published' && (
                    <a
                      href={`https://wa.me/?text=${shareText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <EventEditorModal
          profile={profile}
          manageableClubs={manageableClubs}
          existingEvents={events}
          onClose={() => setShowCreate(false)}
          onCreated={async (eventTitle, st) => {
            if (onEventLifecycle) {
              await onEventLifecycle({
                kind: st === 'published' ? 'published' : 'created',
                eventTitle,
              });
            }
            await onRefresh();
          }}
        />
      )}

      {inspectEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="cems-card w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] dark:border-[#2A2F2A] pb-3">
              <div>
                <h3 className="text-base font-semibold">{inspectEvent.title} · Roster</h3>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
                  {inspectEvent.registeredCount}/{inspectEvent.capacity} confirmed ·{' '}
                  {waitlistOrdered.length} waitlisted (Min-Heap ordered)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEvent(null)}
                className="px-3 py-1.5 rounded border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A] text-xs">
              {eventRegs.length === 0 ? (
                <p className="py-4 text-[#5C615C]">No registrations yet.</p>
              ) : (
                eventRegs.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{r.studentName}</p>
                      <p className="text-[#5C615C] dark:text-[#A1A69F] font-mono">
                        {r.rollNumber || '-'} · {r.department || '-'}
                      </p>
                    </div>
                    <span className="capitalize font-medium">{r.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
