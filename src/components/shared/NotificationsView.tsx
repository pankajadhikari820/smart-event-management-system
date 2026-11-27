import React, { useState } from 'react';
import { Bell, Check, CheckCheck, UserCheck, X } from 'lucide-react';
import { Club, ClubMember, NotificationItem } from '../../types';
import {
  markAllNotificationsRead,
  markNotificationRead,
  respondToClubInvitation,
} from '../../services/firestoreService';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { StatusBadge } from '../ui/StatusBadge';

export function NotificationsView({
  notifications,
  pendingInvitations = [],
  clubs = [],
}: {
  notifications: NotificationItem[];
  pendingInvitations?: ClubMember[];
  clubs?: Club[];
}) {
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);

  const handleInviteAction = async (inv: ClubMember, accept: boolean) => {
    setBusyId(inv.id);
    try {
      const targetClub = clubs.find((c) => c.id === inv.clubId);
      await respondToClubInvitation({ member: inv, club: targetClub, accept });
      showToast(
        accept ? 'Club invitation accepted' : 'Invitation declined',
        accept ? 'success' : 'info',
        accept ? `You are now active in ${inv.clubName || 'the club'} as ${inv.position}.` : undefined
      );
    } catch (err) {
      showToast('Action failed', 'error', err instanceof Error ? err.message : 'Unable to update invitation.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold font-display text-[#1C1E1C] dark:text-[#F2EFE9]">
            Notifications &amp; Invitations
          </h2>
          <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
            Club role invitations, event announcements, attendance updates, and certificate issuance.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <Button
            size="sm"
            variant="outline"
            icon={<CheckCheck className="w-4 h-4" />}
            onClick={() => markAllNotificationsRead(unreadIds)}
          >
            Mark All Read ({unreadIds.length})
          </Button>
        )}
      </div>

      {/* Pending Club Invitations */}
      {pendingInvitations.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1F4A38] dark:text-[#86C4A6]">
            Pending Club Role Invitations ({pendingInvitations.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingInvitations.map((inv) => (
              <div key={inv.id} className="cems-card p-4 space-y-3 border-l-4 border-l-[#1F4A38] dark:border-l-[#3E8B6B]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#1C1E1C] dark:text-[#F2EFE9]">
                      {inv.clubName || 'Campus Club'}
                    </p>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-0.5">
                      Proposed Position: <strong className="text-[#1C1E1C] dark:text-[#F2EFE9]">{inv.position}</strong>
                    </p>
                  </div>
                  <StatusBadge status="invited" label="Pending Acceptance" />
                </div>
                {inv.assignedResponsibilities && (
                  <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                    {inv.assignedResponsibilities}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    loading={busyId === inv.id}
                    icon={<UserCheck className="w-3.5 h-3.5" />}
                    onClick={() => handleInviteAction(inv, true)}
                  >
                    Accept Role
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === inv.id}
                    icon={<X className="w-3.5 h-3.5" />}
                    onClick={() => handleInviteAction(inv, false)}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="No Notifications Yet"
          description="You will receive real-time alerts here for club approvals, event registrations, announcements, and certificates."
        />
      ) : (
        <div className="cems-card divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                !n.isRead ? 'bg-[#E9F2ED]/40 dark:bg-[#182B22]/30' : ''
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs flex-wrap">
                  <span className="font-semibold text-[#1C1E1C] dark:text-[#F2EFE9]">{n.title}</span>
                  <span className="text-[#5C615C]">·</span>
                  <span className="text-[#5C615C] dark:text-[#A1A69F] capitalize">
                    {n.category.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] leading-relaxed">
                  {n.message}
                </p>
              </div>
              {!n.isRead && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Check className="w-3.5 h-3.5" />}
                  onClick={() => markNotificationRead(n.id)}
                >
                  Mark Read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
