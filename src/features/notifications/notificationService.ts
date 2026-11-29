import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { apiGet, apiPost } from '../../lib/api';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  AnnouncementItem,
  DEFAULT_EMAIL_PREFS,
  EmailDeliveryStatus,
  EmailPreferences,
  NotificationItem,
  NotificationType,
  UserProfile,
} from '../../lib/types';

export type EmailPriority = 1 | 2 | 3;

export interface EmailQueueJobSummary {
  jobId: string;
  priority: EmailPriority;
  type: string;
  subject: string;
  status: 'sent' | 'failed' | 'not_configured';
  enqueuedAtMs: number;
  completedAtMs: number;
}

export interface EmailQueueStats {
  pending: number;
  processing: boolean;
  processedCount: number;
  sentCount: number;
  failedCount: number;
  notConfiguredCount: number;
  recentJobs: EmailQueueJobSummary[];
}

export interface NotificationCapabilities {
  emailConfigured: boolean;
  emailProvider: 'gmail_smtp';
  smsFallback: {
    enabled: true;
    mode: 'whatsapp_intent';
    reason: string;
  };
  smsAdapter: {
    enabled: false;
    status: 'disabled';
    reason: string;
  };
  queueStats: EmailQueueStats;
}

export function getPriorityForNotificationType(type: NotificationType): EmailPriority {
  if (type === 'waitlist' || type === 'reminder') return 1;
  if (type === 'registration' || type === 'certificate') return 2;
  return 3;
}

export function buildWhatsAppFallbackUrl(message: string, phoneNumber?: string): string {
  const digits = (phoneNumber || '').replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(message.trim().slice(0, 1200));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function fetchNotificationCapabilities(): Promise<NotificationCapabilities> {
  return apiGet<NotificationCapabilities>('/api/notifications/capabilities');
}

export async function fetchEmailQueueStats(): Promise<EmailQueueStats> {
  return apiGet<EmailQueueStats>('/api/notifications/queue');
}

export async function fetchMyNotifications(uid: string): Promise<NotificationItem[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'notifications'),
        where('recipientUid', '==', uid),
        limit(40)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function fetchCollegeAnnouncements(
  institutionId: string
): Promise<AnnouncementItem[]> {
  if (!institutionId) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'announcements'),
        where('institutionId', '==', institutionId),
        limit(30)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function saveEmailPreferences(
  uid: string,
  prefs: EmailPreferences
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      emailPrefs: prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

function prefEnabledForType(
  prefs: EmailPreferences | undefined,
  type: NotificationType
): boolean {
  const merged = { ...DEFAULT_EMAIL_PREFS, ...(prefs || {}) };
  if (type === 'club') return merged.clubs;
  if (type === 'event') return merged.events;
  if (type === 'registration' || type === 'waitlist') return merged.registrations;
  if (type === 'reminder') return merged.reminders;
  return merged.certificates;
}

export async function dispatchNotificationWithEmail(input: {
  profile: UserProfile;
  recipientUid: string;
  recipientEmail?: string;
  type: NotificationType;
  title: string;
  body: string;
  sendEmail: boolean;
  priority?: EmailPriority;
}): Promise<{
  emailStatus: EmailDeliveryStatus;
  emailError: string;
  priority: EmailPriority;
  queueStats?: EmailQueueStats;
}> {
  const priority = input.priority || getPriorityForNotificationType(input.type);
  let emailStatus: EmailDeliveryStatus = 'not_applicable';
  let emailError = '';
  let queueStats: EmailQueueStats | undefined;

  if (input.sendEmail) {
    const isSelf = input.recipientUid === input.profile.uid;
    if (isSelf && !prefEnabledForType(input.profile.emailPrefs, input.type)) {
      emailStatus = 'skipped_pref';
    } else if (input.recipientEmail) {
      try {
        const res = await apiPost<{
          sent: boolean;
          status: 'sent' | 'failed' | 'not_configured';
          error?: string;
          queueStats?: EmailQueueStats;
        }>('/api/notifications/send-email', {
          to: input.recipientEmail,
          subject: input.title,
          text: input.body,
          priority,
          type: input.type,
        });
        emailStatus = res.status;
        emailError = (res.error || '').slice(0, 300);
        queueStats = res.queueStats;
      } catch (err) {
        emailStatus = 'failed';
        emailError = (err instanceof Error ? err.message : 'Email dispatch error').slice(0, 300);
      }
    }
  }

  const ref = doc(collection(db, 'notifications'));
  const batch = writeBatch(db);
  batch.set(ref, {
    notificationId: ref.id,
    institutionId: input.profile.institutionId,
    collegeAdminUid: input.profile.collegeAdminUid,
    recipientUid: input.recipientUid,
    type: input.type,
    priority,
    title: input.title.trim().slice(0, 140),
    body: input.body.trim().slice(0, 600),
    read: false,
    emailStatus,
    emailError,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${ref.id}`);
  }

  return { emailStatus, emailError, priority, queueStats };
}

export async function publishAnnouncement(input: {
  profile: UserProfile;
  clubId?: string;
  clubName?: string;
  eventId?: string;
  title: string;
  body: string;
}): Promise<void> {
  const ref = doc(collection(db, 'announcements'));
  const batch = writeBatch(db);
  batch.set(ref, {
    announcementId: ref.id,
    institutionId: input.profile.institutionId,
    collegeAdminUid: input.profile.collegeAdminUid,
    clubId: (input.clubId || '').trim(),
    clubName: (input.clubName || '').trim().slice(0, 120),
    eventId: (input.eventId || '').trim(),
    authorUid: input.profile.uid,
    authorName: input.profile.fullName.trim().slice(0, 120),
    title: input.title.trim().slice(0, 140),
    body: input.body.trim().slice(0, 1000),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${ref.id}`);
  }
}
