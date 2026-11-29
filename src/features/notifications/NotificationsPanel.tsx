import React, { useEffect, useState } from 'react';
import { Mail, Megaphone, MessageCircle, Send, Share2 } from 'lucide-react';
import {
  AnnouncementItem,
  Club,
  ClubMember,
  DEFAULT_EMAIL_PREFS,
  EmailPreferences,
  NotificationItem,
  UserProfile,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import {
  buildWhatsAppFallbackUrl,
  dispatchNotificationWithEmail,
  EmailPriority,
  fetchNotificationCapabilities,
  markNotificationRead,
  NotificationCapabilities,
  publishAnnouncement,
  saveEmailPreferences,
} from './notificationService';

interface NotificationsPanelProps {
  profile: UserProfile;
  clubs: Club[];
  memberships: ClubMember[];
  notifications: NotificationItem[];
  announcements: AnnouncementItem[];
  onRefresh: () => Promise<void>;
}

const PRIORITY_LABELS: Record<EmailPriority, string> = {
  1: 'P1 Urgent (Reminder / Waitlist)',
  2: 'P2 High (Registration / Cert)',
  3: 'P3 Normal (Club / Digest)',
};

export function NotificationsPanel({
  profile,
  clubs,
  memberships,
  notifications,
  announcements,
  onRefresh,
}: NotificationsPanelProps) {
  const { showToast } = useToast();
  const [caps, setCaps] = useState<NotificationCapabilities | null>(null);
  const [prefs, setPrefs] = useState<EmailPreferences>({
    ...DEFAULT_EMAIL_PREFS,
    ...(profile.emailPrefs || {}),
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testPriority, setTestPriority] = useState<EmailPriority>(1);
  const [fallbackPhone, setFallbackPhone] = useState('');

  const [annClubId, setAnnClubId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const isFacultyOrAdmin =
    profile.role === 'college_admin' || profile.role === 'faculty_coordinator';

  const postableClubs = clubs.filter((c) => {
    if (c.status !== 'active') return false;
    if (isFacultyOrAdmin || c.leadUid === profile.uid) return true;
    return memberships.some(
      (m) =>
        m.clubId === c.clubId &&
        m.uid === profile.uid &&
        m.status === 'active' &&
        (m.permissions.includes('post_announcements') || m.permissions.includes('manage_events'))
    );
  });

  const refreshCapabilities = () => {
    void fetchNotificationCapabilities()
      .then(setCaps)
      .catch(() => setCaps(null));
  };

  useEffect(() => {
    refreshCapabilities();
  }, []);

  const handleTogglePref = async (key: keyof EmailPreferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSavingPrefs(true);
    try {
      await saveEmailPreferences(profile.uid, next);
      showToast('Email preference saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save preference.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestingEmail(true);
    try {
      const res = await dispatchNotificationWithEmail({
        profile,
        recipientUid: profile.uid,
        recipientEmail: profile.email,
        type: testPriority === 1 ? 'reminder' : testPriority === 2 ? 'registration' : 'event',
        priority: testPriority,
        title: `CEMS Priority P${testPriority} Notification Test`,
        body: `Queued via Min-Heap EmailPriorityQueue (P${testPriority}) for ${profile.fullName} (${profile.email}).`,
        sendEmail: true,
      });
      if (res.queueStats) {
        setCaps((prev) => (prev ? { ...prev, queueStats: res.queueStats! } : prev));
      } else {
        refreshCapabilities();
      }

      if (res.emailStatus === 'sent') {
        showToast(`Priority P${testPriority} email sent via Gmail SMTP.`, 'success');
      } else {
        showToast(
          `In-app notification saved (P${testPriority}). Email status: ${res.emailStatus}${
            res.emailError ? ` (${res.emailError})` : ''
          }`,
          'info'
        );
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch failed.', 'error');
    } finally {
      setTestingEmail(false);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFacultyOrAdmin && !annClubId) {
      showToast('Select a club you manage.', 'error');
      return;
    }
    const chosenClub = clubs.find((c) => c.clubId === annClubId);
    setPostingAnn(true);
    try {
      await publishAnnouncement({
        profile,
        clubId: chosenClub?.clubId || '',
        clubName: chosenClub?.name || 'College Administration',
        title: annTitle,
        body: annBody,
      });
      showToast('Announcement published to college feed.', 'success');
      setAnnTitle('');
      setAnnBody('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish announcement.', 'error');
    } finally {
      setPostingAnn(false);
    }
  };

  const queueStats = caps?.queueStats;
  const latestReminderText =
    notifications[0]
      ? `${notifications[0].title}\n${notifications[0].body}`
      : `CEMS Campus Update for ${profile.fullName}`;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Email Priority Queue + WhatsApp SMS Fallback + Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <div className="cems-card p-5 space-y-4">
            <h3 className="text-sm font-semibold">Gmail SMTP Priority Queue &amp; SMS Fallback</h3>

            <div className="space-y-1.5 text-xs text-[#5C615C] dark:text-[#A1A69F]">
              <p>
                Gmail SMTP:{' '}
                <span className="font-medium text-[#1C1E1C] dark:text-[#F2EFE9]">
                  {caps
                    ? caps.emailConfigured
                      ? 'Configured (smtp.gmail.com:465)'
                      : 'Not configured (set GMAIL_USER & GMAIL_APP_PASSWORD)'
                    : 'Checking...'}
                </span>
              </p>
              <p>
                SMS Fallback:{' '}
                <span className="font-medium text-[#1F4A38] dark:text-[#3E8B6B]">
                  {caps?.smsFallback.reason || 'WhatsApp share intent (wa.me) active'}
                </span>
              </p>
              {queueStats && (
                <p className="font-mono tabular-nums pt-1">
                  Queue: {queueStats.pending} pending · {queueStats.processedCount} processed (
                  {queueStats.sentCount} sent, {queueStats.notConfiguredCount} unconfigured,{' '}
                  {queueStats.failedCount} failed)
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
              <label className="block text-xs font-medium">Queue Priority Level (Min-Heap)</label>
              <div className="flex flex-wrap gap-2">
                <select
                  value={testPriority}
                  onChange={(e) => setTestPriority(Number(e.target.value) as EmailPriority)}
                  className="cems-input text-xs flex-1 min-w-[180px]"
                >
                  <option value={1}>{PRIORITY_LABELS[1]}</option>
                  <option value={2}>{PRIORITY_LABELS[2]}</option>
                  <option value={3}>{PRIORITY_LABELS[3]}</option>
                </select>
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={() => void handleSendTestEmail()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingEmail ? 'Queuing...' : 'Queue Test Email'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A]">
              <label className="block text-xs font-medium">
                WhatsApp Share Intent (Zero-Cost SMS Fallback)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="tel"
                  value={fallbackPhone}
                  onChange={(e) => setFallbackPhone(e.target.value)}
                  placeholder="Optional WhatsApp phone (e.g. 9198...)"
                  className="cems-input text-xs flex-1 min-w-[180px]"
                />
                <a
                  href={buildWhatsAppFallbackUrl(latestReminderText, fallbackPhone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D3CCC0] dark:border-[#394039] text-xs font-medium hover:bg-[#F3EFE9] dark:hover:bg-[#202420] whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#1F4A38] dark:text-[#3E8B6B]" />
                  <span>Send via WhatsApp</span>
                </a>
              </div>
            </div>

            {queueStats && queueStats.recentJobs.length > 0 && (
              <div className="pt-2 border-t border-[#E5E0D8] dark:border-[#2A2F2A] space-y-1">
                <p className="text-xs font-semibold">Recent Priority Queue Jobs</p>
                {queueStats.recentJobs.slice(0, 4).map((job) => (
                  <p
                    key={job.jobId}
                    className="text-[11px] font-mono text-[#5C615C] dark:text-[#A1A69F] truncate"
                  >
                    [P{job.priority}] {job.subject} → {job.status}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="cems-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
              <h3 className="text-sm font-semibold">My Email Notification Preferences</h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {(
                [
                  ['clubs', 'New clubs & club approvals'],
                  ['events', 'New campus events published'],
                  ['registrations', 'Registration & waitlist promotion updates'],
                  ['reminders', 'Event reminders'],
                  ['certificates', 'Verified certificate issuance'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={prefs[key]}
                    onChange={() => void handleTogglePref(key)}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Notifications Inbox */}
        <div className="lg:col-span-7 cems-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between">
            <h3 className="text-sm font-semibold">My In-App Notifications</h3>
            <span className="text-xs text-[#5C615C] dark:text-[#A1A69F] tabular-nums">
              {notifications.filter((n) => !n.read).length} unread
            </span>
          </div>
          {notifications.length === 0 ? (
            <p className="p-6 text-xs text-[#5C615C] dark:text-[#A1A69F]">
              No notifications yet. Registrations, waitlist promotions, and certificates appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A] max-h-[520px] overflow-y-auto">
              {notifications.map((n) => (
                <div key={n.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={
                        n.read ? 'font-medium' : 'font-bold text-[#1F4A38] dark:text-[#3E8B6B]'
                      }
                    >
                      {n.title}
                    </p>
                    <div className="flex items-center gap-3 shrink-0">
                      <a
                        href={buildWhatsAppFallbackUrl(`${n.title}\n${n.body}`, fallbackPhone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(n.id).then(onRefresh)}
                          className="text-xs underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[#5C615C] dark:text-[#A1A69F]">{n.body}</p>
                  <p className="text-[11px] font-mono text-[#5C615C] dark:text-[#A1A69F]">
                    Priority: P{n.priority || 2} · Type: {n.type} · Email: {n.emailStatus}
                    {n.emailError ? ` (${n.emailError})` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Announcements Composer & College Feed */}
      {(isFacultyOrAdmin || postableClubs.length > 0) && (
        <form onSubmit={(e) => void handlePostAnnouncement(e)} className="cems-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#1F4A38] dark:text-[#3E8B6B]" />
            <h3 className="text-sm font-semibold">Post Campus / Club Announcement</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Scope / Club</label>
              <select
                value={annClubId}
                onChange={(e) => setAnnClubId(e.target.value)}
                className="cems-input text-xs"
              >
                {isFacultyOrAdmin && <option value="">College-Wide Broadcast</option>}
                {!isFacultyOrAdmin && <option value="">Select club...</option>}
                {postableClubs.map((c) => (
                  <option key={c.clubId} value={c.clubId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Headline</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="cems-input text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Message</label>
              <textarea
                rows={2}
                required
                minLength={2}
                maxLength={1000}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="cems-input text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={postingAnn}
            className="px-4 py-2 rounded-lg bg-[#1F4A38] hover:bg-[#17382A] dark:bg-[#3E8B6B] text-white text-xs font-medium min-h-[40px]"
          >
            {postingAnn ? 'Publishing...' : 'Publish Announcement'}
          </button>
        </form>
      )}

      <div className="cems-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E0D8] dark:border-[#2A2F2A]">
          <h3 className="text-sm font-semibold">College Announcements</h3>
        </div>
        {announcements.length === 0 ? (
          <p className="p-5 text-xs text-[#5C615C] dark:text-[#A1A69F]">No announcements yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{a.title}</p>
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                    {a.clubName || 'College Administration'} · Posted by {a.authorName}
                  </p>
                  <p className="text-sm text-[#5C615C] dark:text-[#A1A69F] pt-1">{a.body}</p>
                </div>
                <a
                  href={buildWhatsAppFallbackUrl(
                    `${a.title}\n${a.body}\n— ${a.clubName || 'CEMS'}`,
                    fallbackPhone
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E0D8] dark:border-[#2A2F2A] text-xs font-medium shrink-0 w-fit"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp Share</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
