import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  Club,
  ClubMember,
  ClubPermission,
  ClubPosition,
} from '../../lib/types';
import { useToast } from '../../components/ToastContext';
import { updateClubMemberRoleOrStatus } from './clubService';

interface ClubMembersModalProps {
  club: Club;
  members: ClubMember[];
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const POSITIONS: ClubPosition[] = [
  'Member',
  'Coordinator',
  'Secretary',
  'Treasurer',
  'Vice Lead',
  'Club Lead',
];

const PERMISSION_LABELS: { id: ClubPermission; label: string }[] = [
  { id: 'manage_events', label: 'Manage Events' },
  { id: 'scan_qr', label: 'Host QR Session' },
  { id: 'post_announcements', label: 'Announcements' },
  { id: 'manage_volunteers', label: 'Volunteers' },
];

export function ClubMembersModal({
  club,
  members,
  onClose,
  onUpdated,
}: ClubMembersModalProps) {
  const { showToast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleUpdate = async (
    member: ClubMember,
    status: 'pending' | 'active' | 'rejected',
    position: ClubPosition,
    permissions: ClubPermission[]
  ) => {
    setBusyId(member.id);
    try {
      await updateClubMemberRoleOrStatus(club, member, {
        status,
        position,
        permissions,
      });
      showToast(`Updated ${member.fullName}.`, 'success');
      await onUpdated();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Member update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const togglePermission = (
    member: ClubMember,
    perm: ClubPermission
  ): ClubPermission[] => {
    const exists = member.permissions.includes(perm);
    return exists
      ? member.permissions.filter((p) => p !== perm)
      : [...member.permissions, perm];
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="cems-card w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">{club.name} · Members &amp; Positions</h3>
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
              Approve join requests and assign core team permissions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg hover:bg-[#F3EFE9] dark:hover:bg-[#202420]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
          {members.length === 0 ? (
            <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">No member records yet.</p>
          ) : (
            members.map((m) => (
              <div key={m.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{m.fullName}</p>
                    <p className="text-xs text-[#5C615C] dark:text-[#A1A69F]">
                      {m.department || 'Department N/A'} · Status: {m.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {m.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() =>
                            void handleUpdate(m, 'active', m.position, m.permissions)
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1F4A38] text-white text-xs font-medium"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => void handleUpdate(m, 'rejected', 'Member', [])}
                          className="px-3 py-1.5 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-medium"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {m.status === 'active' && (
                      <select
                        disabled={busyId === m.id || m.uid === club.leadUid}
                        value={m.position}
                        onChange={(e) =>
                          void handleUpdate(
                            m,
                            'active',
                            e.target.value as ClubPosition,
                            m.permissions
                          )
                        }
                        className="cems-input text-xs py-1.5 w-36"
                      >
                        {POSITIONS.map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {m.status === 'active' && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    {PERMISSION_LABELS.map((perm) => {
                      const checked = m.permissions.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className="inline-flex items-center gap-1.5 cursor-pointer text-[#5C615C] dark:text-[#A1A69F]"
                        >
                          <input
                            type="checkbox"
                            disabled={busyId === m.id}
                            checked={checked}
                            onChange={() =>
                              void handleUpdate(
                                m,
                                'active',
                                m.position,
                                togglePermission(m, perm.id)
                              )
                            }
                          />
                          <span>{perm.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
